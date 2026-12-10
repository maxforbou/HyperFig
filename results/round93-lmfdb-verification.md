# Round 93: Conder–LMFDB comparison

Comparison completed **2026-12-10 (UTC)** using the official read-only LMFDB MCP endpoint and GAP. The app’s 70-entry deduplicated surface list was **not changed**.

## Method

The input was all 163 Conder presentations retained in `.scratch/triangle/triangle_quotients_g2_7.json`. The checker constructed the oriented triangle group $P=\langle x,y,z\mid x^p=y^q=(xyz)^r=1\rangle$, identified each Conder quotient with GAP, and compared its surface kernel with kernels from LMFDB generating vectors. It used direct homomorphisms first and `GQuotients` automorphism classes when direct generators did not agree. Thus this was an action/kernel comparison, not merely a genus/group/signature comparison.

The database query was on `hgcwa_passports` with `genus BETWEEN 2 AND 7 AND r = 3`, including `gen_vectors`, `group`, `signature`, `full_auto`, `signH` and passport labels. It downloaded **963 rows**, of which **960** had a matching Conder genus/order/signature key and were used. The other three were quotient-genus-1 rows: `4.3-1.1.3-3-3.1.1`, `4.3-1.1.3-3-3.2.1` and `4.4-2.1.2-2-2.1.1`.

## Results

Every one of the **163 actions has at least one exact kernel match**.

| Genus | Conder actions matched | Matching vector links | Actions with some full-action match |
|---:|---:|---:|---:|
| 2 | 11 | 27 | 3 |
| 3 | 25 | 114 | 8 |
| 4 | 28 | 128 | 10 |
| 5 | 31 | 190 | 13 |
| 6 | 33 | 371 | 19 |
| 7 | 35 | 334 | 20 |
| **Total** | **163** | **1,164** | **73** |

The links used **960 distinct LMFDB rows**, **366** with `full_auto=null`. There were **843** direct matches and **321** matches through `GQuotients`. Every matched LMFDB group label agreed with the independently computed GAP SmallGroup ID (0 inconsistent labels).

A matching vector link is **not** a new surface: several LMFDB vectors can match one Conder presentation, and a row can occur in several matches. The counts are consequently not a revised surface or passport count. Non-canonical generating vectors, aliases and passport ambiguity are retained in the detailed result rather than treated as discrepancies.

Recorded examples include:
- T2.1 (Bolza) matching the two full `[48,29]` actions `2.48-29.0.2-3-8.1.1` and `.2.1`, with `[0,2,3,8]`.
- T3.1 (Klein quartic) matching `3.168-42.0.2-3-7.1.1` and `.2.1`, both full `[168,42]` actions with `[0,2,3,7]`.
- T3.24 matching multiple `[7,1]` rows with full signatures `[0,2,7,14]` and `[0,2,3,7]`, rather than one canonical passport.

`full_auto=null` marks a full action **for the corresponding LMFDB family**; it is not a blanket assertion about every particular surface, nor a replacement for the app’s spectral deduplication. No unmatched row was interpreted as an app-list error.

## Files and reproduction

- Checker: `scripts/check-lmfdb.py` (Python standard library plus GAP).
- Detailed scratch report: `.scratch/round93-lmfdb-report.json`, with every matched passport label, match method, GAP group ID, full-action flag and full signature.
- GAP log: `.scratch/round93-lmfdb-report.gap.log`.
- Exported CSV: `.scratch/hgcwa-r3-g2-7.csv`, SHA-256 `e47b28d7f518440d7f374ba6071abf40d228f1dd00907d601e5aa352e3951964`.
- Scratch GAP input: `.scratch/round93-lmfdb-report.g`.

Run with:
`python3 scripts/check-lmfdb.py .scratch/triangle/triangle_quotients_g2_7.json .scratch/hgcwa-r3-g2-7.csv --gap gap --output .scratch/round93-lmfdb-report.json`

The downloaded rows and generated GAP input belong in `.scratch` and are not committed. The LMFDB snapshots, primary source documentation and scope caveats are linked in the References section of `docs.html`.
