#!/usr/bin/env python3
"""
OpenChemWorks Fed-Batch Stoichiometric Efficiency & Catabolic Overflow Analyzer
Method anchor: RUN-1 ($1,990 / up to 24 timepoints, 19 AAs + NH3 by AQC-HPLC)
Primary literature:
- Mulukutla et al. (2017) Biotechnol. Bioeng. 114(8):1779-1790 (PMID 28501229)
- Mulukutla et al. (2019) Metab. Eng. 54:54-68 (PMID 30831191)
- Szeliova et al. (2020) Metab. Eng. 61:288-300 (PMID 32619503)
- Hefzi et al. (2016) Cell Syst. 3(5):434-443 (PMID 27883890)
- Carrillo-Cocom et al. (2015) Cytotechnology 67(5):809-820 (PMID 24801120)
"""
from __future__ import annotations
import csv
import math
from dataclasses import dataclass

# Approximate residue mass fractions (mmol AA per g dry CHO cellular protein, Szeliova 2020)
# and humanized IgG1 heavy+light chain composition (mmol AA per g secreted IgG1).
CHO_AA_MMOL_PER_GPROT = {
    "Phe": 0.34, "Tyr": 0.23, "Trp": 0.08, "Leu": 0.72, "Ile": 0.42,
    "Val": 0.56, "Gln": 0.41, "Asn": 0.38, "Ser": 0.54,
}
IGG1_AA_MMOL_PER_G = {
    "Phe": 0.25, "Tyr": 0.31, "Trp": 0.14, "Leu": 0.57, "Ile": 0.21,
    "Val": 0.73, "Gln": 0.41, "Asn": 0.28, "Ser": 1.05,
}
PRECURSOR_THRESHOLD_MM = {"Phe", "Tyr", "Trp", "Leu", "Ile", "Val"}


@dataclass
class IntervalMetrics:
    aa: str
    consumed_mm: float
    anabolic_mm: float
    overflow_mm: float
    eta_pct: float
    end_mm: float
    status: str


def analyze_interval(
    dt_days: float,
    vcd_start_m_per_ml: float,
    vcd_end_m_per_ml: float,
    igg_gain_g_per_l: float,
    aa_start_mm: dict[str, float],
    aa_feed_mm_eq: dict[str, float],
    aa_end_mm: dict[str, float],
    dcw_pg_per_cell: float = 250.0,
    protein_fraction: float = 0.55,
) -> list[IntervalMetrics]:
    """Compute interval consumption, anabolic sink, and catabolic overflow per AA."""
    delta_vcd = max(0.0, vcd_end_m_per_ml - vcd_start_m_per_ml)
    # 10^6 cells/mL = 10^9 cells/L; 1 pg = 10^-12 g -> 10^-3 gDCW/L per (10^6 cells/mL * pg/cell)
    delta_dcw_g_per_l = delta_vcd * dcw_pg_per_cell * 1e-3
    delta_cell_prot_g_per_l = delta_dcw_g_per_l * protein_fraction

    out: list[IntervalMetrics] = []
    for aa in CHO_AA_MMOL_PER_GPROT:
        c0 = aa_start_mm[aa]
        c_feed = aa_feed_mm_eq[aa]
        c1 = aa_end_mm[aa]
        consumed = max(0.0, c0 + c_feed - c1)
        anab = (
            delta_cell_prot_g_per_l * CHO_AA_MMOL_PER_GPROT[aa]
            + max(0.0, igg_gain_g_per_l) * IGG1_AA_MMOL_PER_G[aa]
        )
        overflow = max(0.0, consumed - anab)
        eta = (min(anab, consumed) / consumed * 100.0) if consumed > 1e-9 else 0.0
        if aa in PRECURSOR_THRESHOLD_MM and (c1 > 1.5 or overflow > 1.5):
            status = "OVERFLOW RISK"
        elif c1 < 0.25:
            status = "DEPLETION RISK"
        else:
            status = "BALANCED"
        out.append(IntervalMetrics(aa, consumed, anab, overflow, eta, c1, status))
    return out


if __name__ == "__main__":
    # Built-in example: overfed mAb exponential/early-stationary interval (Day 3 -> Day 6)
    results = analyze_interval(
        dt_days=3.0,
        vcd_start_m_per_ml=4.0,
        vcd_end_m_per_ml=16.0,
        igg_gain_g_per_l=1.2,
        aa_start_mm={"Phe": 2.4, "Tyr": 1.8, "Trp": 0.9, "Leu": 4.5, "Ile": 3.1, "Val": 3.8, "Gln": 4.2, "Asn": 3.6, "Ser": 4.0},
        aa_feed_mm_eq={"Phe": 2.8, "Tyr": 2.2, "Trp": 1.1, "Leu": 5.5, "Ile": 3.4, "Val": 4.2, "Gln": 3.0, "Asn": 3.5, "Ser": 4.4},
        aa_end_mm={"Phe": 2.1, "Tyr": 1.7, "Trp": 0.95, "Leu": 3.2, "Ile": 2.3, "Val": 2.9, "Gln": 1.4, "Asn": 1.6, "Ser": 1.9},
    )
    print(f"{'AA':<5} {'Cons(mM)':>9} {'Anab(mM)':>9} {'Over(mM)':>9} {'Eta%':>7} {'End(mM)':>8}  Status")
    for r in results:
        print(f"{r.aa:<5} {r.consumed_mm:9.2f} {r.anabolic_mm:9.2f} {r.overflow_mm:9.2f} {r.eta_pct:6.1f}% {r.end_mm:8.2f}  {r.status}")
