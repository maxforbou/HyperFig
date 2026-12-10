// Internal finite triangle-group data (credited in README and offline documentation).
// Duplicate actions were removed by comparing length spectra. Only one systole per surface is embedded.
const TRIANGLE_SURFACE_DATA=[
 {
  "label": "T2.2",
  "genus": 2,
  "order": 24,
  "signature": [
   2,
   4,
   6
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^6"
  ],
  "aliases": [
   "T2.2",
   "T2.5",
   "T2.8",
   "T2.9"
  ],
  "triangleAliases": [
   {
    "label": "T2.5",
    "signature": [
     2,
     6,
     6
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^6"
    ],
    "order": 12
   },
   {
    "label": "T2.8",
    "signature": [
     3,
     4,
     4
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y * x^-1 * z",
     "y^4"
    ],
    "order": 12
   },
   {
    "label": "T2.9",
    "signature": [
     3,
     6,
     6
    ],
    "relators": [
     "x^3",
     "y^-1 * x^-1 * y^-1",
     "y * z^-1"
    ],
    "order": 6
   }
  ],
  "name": "Accola–Maclachlan genus 2 curve",
  "systole": 2.633916
 },
 {
  "label": "T2.4",
  "genus": 2,
  "order": 10,
  "signature": [
   2,
   5,
   10
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * z * y",
   "y^-5"
  ],
  "aliases": [
   "T2.4",
   "T2.11"
  ],
  "triangleAliases": [
   {
    "label": "T2.11",
    "signature": [
     5,
     5,
     5
    ],
    "relators": [
     "x^-2 * y^-1",
     "y * x^-1 * y",
     "x * z^-1"
    ],
    "order": 5
   }
  ],
  "name": "Wiman type I, genus 2",
  "systole": 2.765143
 },
 {
  "label": "T2.1",
  "genus": 2,
  "order": 48,
  "signature": [
   2,
   3,
   8
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "z * y * x * z * y^-1 * z^-1 * x * z"
  ],
  "aliases": [
   "T2.1",
   "T2.3",
   "T2.6",
   "T2.7",
   "T2.10"
  ],
  "triangleAliases": [
   {
    "label": "T2.3",
    "signature": [
     2,
     4,
     8
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "y^4",
     "(y * z^-1)^2",
     "z^-1 * x * y^-1 * z^-2"
    ],
    "order": 16
   },
   {
    "label": "T2.6",
    "signature": [
     2,
     8,
     8
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^3 * z^-1"
    ],
    "order": 8
   },
   {
    "label": "T2.7",
    "signature": [
     3,
     3,
     4
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^3",
     "z^4",
     "z * y * x^-1 * y^-1 * x"
    ],
    "order": 24
   },
   {
    "label": "T2.10",
    "signature": [
     4,
     4,
     4
    ],
    "relators": [
     "x * y * z",
     "y * x^-1 * z",
     "z^-1 * x^-1 * y"
    ],
    "order": 8
   }
  ],
  "name": "Bolza surface = Wiman type II, genus 2",
  "systole": 3.057142
 },
 {
  "label": "T3.6",
  "genus": 3,
  "order": 32,
  "signature": [
   2,
   4,
   8
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-4 * x * y * z^-3"
  ],
  "aliases": [
   "T3.6",
   "T3.11",
   "T3.19",
   "T3.22"
  ],
  "triangleAliases": [
   {
    "label": "T3.11",
    "signature": [
     2,
     8,
     8
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^-8"
    ],
    "order": 16
   },
   {
    "label": "T3.19",
    "signature": [
     4,
     4,
     4
    ],
    "relators": [
     "x * y * z",
     "y * x^-1 * z",
     "x^4",
     "y^4"
    ],
    "order": 16
   },
   {
    "label": "T3.22",
    "signature": [
     4,
     8,
     8
    ],
    "relators": [
     "y^-1 * x^-1 * y^-1",
     "x^4",
     "y * z^-1"
    ],
    "order": 8
   }
  ],
  "name": "Accola–Maclachlan genus 3 curve",
  "systole": 3.057142
 },
 {
  "label": "T3.9",
  "genus": 3,
  "order": 14,
  "signature": [
   2,
   7,
   14
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * z * y",
   "y^-7"
  ],
  "aliases": [
   "T3.9",
   "T3.24"
  ],
  "triangleAliases": [
   {
    "label": "T3.24",
    "signature": [
     7,
     7,
     7
    ],
    "relators": [
     "x^-2 * y^-1",
     "y^-2 * x * y^-1",
     "x * z^-1"
    ],
    "order": 7
   }
  ],
  "name": "Wiman type I, genus 3",
  "systole": 3.154824
 },
 {
  "label": "T3.7",
  "genus": 3,
  "order": 24,
  "signature": [
   2,
   4,
   12
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-2 * x * y^-1 * z^-3"
  ],
  "aliases": [
   "T3.7",
   "T3.12",
   "T3.21"
  ],
  "triangleAliases": [
   {
    "label": "T3.12",
    "signature": [
     2,
     12,
     12
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^5 * z^-1"
    ],
    "order": 12
   },
   {
    "label": "T3.21",
    "signature": [
     4,
     4,
     6
    ],
    "relators": [
     "x * y * z",
     "z * x^-1 * y^-1",
     "x^4",
     "z * y^-1 * x * z"
    ],
    "order": 12
   }
  ],
  "name": "Wiman type II, genus 3",
  "systole": 3.325772
 },
 {
  "label": "T3.4",
  "genus": 3,
  "order": 48,
  "signature": [
   2,
   4,
   6
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-2)^2",
   "z^6"
  ],
  "aliases": [
   "T3.4",
   "T3.8",
   "T3.16"
  ],
  "triangleAliases": [
   {
    "label": "T3.8",
    "signature": [
     2,
     6,
     6
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * y^-2 * z^-2",
     "y^6"
    ],
    "order": 24
   },
   {
    "label": "T3.16",
    "signature": [
     3,
     4,
     4
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "x^-1 * y^-1 * x * z",
     "y^4"
    ],
    "order": 24
   }
  ],
  "systole": 3.525494
 },
 {
  "label": "T3.18",
  "genus": 3,
  "order": 9,
  "signature": [
   3,
   9,
   9
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "x * z * y",
   "y^-2 * z"
  ],
  "aliases": [
   "T3.18"
  ],
  "systole": 3.738653
 },
 {
  "label": "T3.2",
  "genus": 3,
  "order": 96,
  "signature": [
   2,
   3,
   8
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "z^-4 * x * y * z^-3",
   "z * y * x * z * y^-1 * z * y^-1 * z^-1 * x"
  ],
  "aliases": [
   "T3.2",
   "T3.5",
   "T3.10",
   "T3.13",
   "T3.20",
   "T3.23"
  ],
  "triangleAliases": [
   {
    "label": "T3.5",
    "signature": [
     2,
     4,
     8
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "y^4",
     "x * z * y^-1 * z^-2"
    ],
    "order": 32
   },
   {
    "label": "T3.10",
    "signature": [
     2,
     8,
     8
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "z^-1 * y^2 * z^-1"
    ],
    "order": 16
   },
   {
    "label": "T3.13",
    "signature": [
     3,
     3,
     4
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^3",
     "z^4",
     "z * x^-1 * y^-1 * x * y^-1 * x"
    ],
    "order": 48
   },
   {
    "label": "T3.20",
    "signature": [
     4,
     4,
     4
    ],
    "relators": [
     "x * y * z",
     "x * z * y",
     "x^4",
     "y^4"
    ],
    "order": 16
   },
   {
    "label": "T3.23",
    "signature": [
     4,
     8,
     8
    ],
    "relators": [
     "x * y * z",
     "y * x^-1 * y",
     "z * x^-1 * z"
    ],
    "order": 8
   }
  ],
  "name": "Fermat quartic",
  "systole": 3.797846
 },
 {
  "label": "T3.1",
  "genus": 3,
  "order": 168,
  "signature": [
   2,
   3,
   7
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "z^-3 * x * y * z^-3",
   "y * x * z * y * x * z * y^-1 * z * y^-1 * z^-1 * x * z"
  ],
  "aliases": [
   "T3.1",
   "T3.15",
   "T3.25"
  ],
  "triangleAliases": [
   {
    "label": "T3.15",
    "signature": [
     3,
     3,
     7
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^3",
     "z * y * x * z"
    ],
    "order": 21
   },
   {
    "label": "T3.25",
    "signature": [
     7,
     7,
     7
    ],
    "relators": [
     "x^-2 * y",
     "x * y * z",
     "z * x^-1 * z"
    ],
    "order": 7
   }
  ],
  "name": "Klein quartic",
  "systole": 3.935946
 },
 {
  "label": "T3.3",
  "genus": 3,
  "order": 48,
  "signature": [
   2,
   3,
   12
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "x * z^2 * y^-1 * z^-3"
  ],
  "aliases": [
   "T3.3",
   "T3.14",
   "T3.17"
  ],
  "triangleAliases": [
   {
    "label": "T3.14",
    "signature": [
     3,
     3,
     6
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^3",
     "y^-1 * z^-1 * x * z"
    ],
    "order": 24
   },
   {
    "label": "T3.17",
    "signature": [
     3,
     4,
     12
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "x * z * y",
     "y^4"
    ],
    "order": 12
   }
  ],
  "name": "Picard curve (Schmutz M(3))",
  "systole": 3.983305
 },
 {
  "label": "T4.4",
  "genus": 4,
  "order": 40,
  "signature": [
   2,
   4,
   10
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-6 * x * y * z^-3"
  ],
  "aliases": [
   "T4.4",
   "T4.11",
   "T4.22",
   "T4.26"
  ],
  "triangleAliases": [
   {
    "label": "T4.11",
    "signature": [
     2,
     10,
     10
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^-1 * z * y^-7 * z"
    ],
    "order": 20
   },
   {
    "label": "T4.22",
    "signature": [
     4,
     4,
     5
    ],
    "relators": [
     "x * y * z",
     "z * x^-1 * y^-1",
     "x^4",
     "z^2 * y^-1 * x^-1 * z^2"
    ],
    "order": 20
   },
   {
    "label": "T4.26",
    "signature": [
     5,
     10,
     10
    ],
    "relators": [
     "y^-1 * x^-1 * y^-1",
     "x^-5",
     "y * z^-1"
    ],
    "order": 10
   }
  ],
  "systole": 3.233843
 },
 {
  "label": "T4.10",
  "genus": 4,
  "order": 18,
  "signature": [
   2,
   9,
   18
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * z * y",
   "y^-9"
  ],
  "aliases": [
   "T4.10",
   "T4.28"
  ],
  "triangleAliases": [
   {
    "label": "T4.28",
    "signature": [
     9,
     9,
     9
    ],
    "relators": [
     "x^-2 * y^-1",
     "y^2 * x^-1 * y^2",
     "x * z^-1"
    ],
    "order": 9
   }
  ],
  "name": "Wiman type I, genus 4",
  "systole": 3.304956
 },
 {
  "label": "T4.5",
  "genus": 4,
  "order": 32,
  "signature": [
   2,
   4,
   16
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-4 * x * y^-1 * z^-3"
  ],
  "aliases": [
   "T4.5",
   "T4.12",
   "T4.23"
  ],
  "triangleAliases": [
   {
    "label": "T4.12",
    "signature": [
     2,
     16,
     16
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^-7 * z"
    ],
    "order": 16
   },
   {
    "label": "T4.23",
    "signature": [
     4,
     4,
     8
    ],
    "relators": [
     "x * y * z",
     "z * x^-1 * y^-1",
     "x^4",
     "z * y * x^-1 * z^2"
    ],
    "order": 16
   }
  ],
  "name": "Wiman type II, genus 4",
  "systole": 3.414641
 },
 {
  "label": "T4.15",
  "genus": 4,
  "order": 24,
  "signature": [
   3,
   4,
   6
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "y^4",
   "z * y * x^-1 * z"
  ],
  "aliases": [
   "T4.15"
  ],
  "systole": 3.626187
 },
 {
  "label": "T4.3",
  "genus": 4,
  "order": 72,
  "signature": [
   2,
   4,
   6
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "z * y * x * y^-1 * z^-1 * x",
   "z^6"
  ],
  "aliases": [
   "T4.3",
   "T4.7",
   "T4.14",
   "T4.17"
  ],
  "triangleAliases": [
   {
    "label": "T4.7",
    "signature": [
     2,
     6,
     6
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "(y * z^-1)^2",
     "y^6",
     "z^6"
    ],
    "order": 36
   },
   {
    "label": "T4.14",
    "signature": [
     3,
     4,
     4
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^4",
     "(y * z^-1)^2",
     "z^4"
    ],
    "order": 36
   },
   {
    "label": "T4.17",
    "signature": [
     3,
     6,
     6
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y * x^-1 * z",
     "y^-6"
    ],
    "order": 18
   }
  ],
  "systole": 3.849695
 },
 {
  "label": "T4.24",
  "genus": 4,
  "order": 12,
  "signature": [
   4,
   6,
   12
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "x^4",
   "y^-2 * x^-1 * z"
  ],
  "aliases": [
   "T4.24"
  ],
  "systole": 3.983305
 },
 {
  "label": "T4.25",
  "genus": 4,
  "order": 10,
  "signature": [
   5,
   10,
   10
  ],
  "relators": [
   "x * y * z",
   "y * x^-1 * y",
   "z^-1 * x^2 * z^-1"
  ],
  "aliases": [
   "T4.25"
  ],
  "systole": 4.088832
 },
 {
  "label": "T4.8",
  "genus": 4,
  "order": 36,
  "signature": [
   2,
   6,
   6
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * y^-2 * z^-1 * y",
   "y^6",
   "z^6"
  ],
  "aliases": [
   "T4.8",
   "T4.18",
   "T4.19"
  ],
  "triangleAliases": [
   {
    "label": "T4.18",
    "signature": [
     3,
     6,
     6
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "x^-1 * y^-1 * x * z",
     "z^-1 * y^2 * z^-1"
    ],
    "order": 18
   },
   {
    "label": "T4.19",
    "signature": [
     3,
     6,
     6
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "x * z * y",
     "y^-6"
    ],
    "order": 18
   }
  ],
  "systole": 4.126874
 },
 {
  "label": "T4.16",
  "genus": 4,
  "order": 15,
  "signature": [
   3,
   5,
   15
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "x * z * y",
   "y^-5"
  ],
  "aliases": [
   "T4.16"
  ],
  "systole": 4.278421
 },
 {
  "label": "T4.2",
  "genus": 4,
  "order": 120,
  "signature": [
   2,
   4,
   5
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "z^-2 * x * y * z^-2",
   "x * z * y * x * y^-1 * z^-1 * x * y^-1 * z^-1"
  ],
  "aliases": [
   "T4.2",
   "T4.6",
   "T4.21"
  ],
  "triangleAliases": [
   {
    "label": "T4.6",
    "signature": [
     2,
     5,
     5
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "y^-5",
     "z^-2 * x * y * z^-2",
     "(z^-1 * y)^3"
    ],
    "order": 60
   },
   {
    "label": "T4.21",
    "signature": [
     4,
     4,
     5
    ],
    "relators": [
     "x * y * z",
     "x^4",
     "(x * y^-1)^2",
     "y^4",
     "z^-1 * y * x * z^-1"
    ],
    "order": 20
   }
  ],
  "name": "Bring's curve",
  "systole": 4.603183
 },
 {
  "label": "T4.1",
  "genus": 4,
  "order": 72,
  "signature": [
   2,
   3,
   12
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "x * z * y * x * z * y * x * y^-1 * z^-1",
   "x * z^3 * y^2 * z^-4"
  ],
  "aliases": [
   "T4.1",
   "T4.9",
   "T4.13",
   "T4.20",
   "T4.27"
  ],
  "triangleAliases": [
   {
    "label": "T4.9",
    "signature": [
     2,
     6,
     12
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * y^-2 * z^-1 * y",
     "x * z * y^-1 * z^-2",
     "y^6"
    ],
    "order": 24
   },
   {
    "label": "T4.13",
    "signature": [
     3,
     3,
     6
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^3",
     "z^-2 * x^-1 * z * y^-1",
     "z * x^-1 * y^-1 * x * y^-1 * x"
    ],
    "order": 36
   },
   {
    "label": "T4.20",
    "signature": [
     3,
     12,
     12
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "x * z * y",
     "z^-1 * y^2 * z^-1"
    ],
    "order": 12
   },
   {
    "label": "T4.27",
    "signature": [
     6,
     6,
     6
    ],
    "relators": [
     "x * y * z",
     "x * z * y",
     "y^-1 * x^2 * y^-1",
     "z^-1 * x^2 * z^-1"
    ],
    "order": 12
   }
  ],
  "systole": 4.624499
 },
 {
  "label": "T5.7",
  "genus": 5,
  "order": 48,
  "signature": [
   2,
   4,
   12
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-12"
  ],
  "aliases": [
   "T5.7",
   "T5.15",
   "T5.25",
   "T5.29"
  ],
  "triangleAliases": [
   {
    "label": "T5.15",
    "signature": [
     2,
     12,
     12
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^-1 * z^3 * y^-7 * z"
    ],
    "order": 24
   },
   {
    "label": "T5.25",
    "signature": [
     4,
     4,
     6
    ],
    "relators": [
     "x * y * z",
     "z * x^-1 * y^-1",
     "x^4",
     "z^6"
    ],
    "order": 24
   },
   {
    "label": "T5.29",
    "signature": [
     6,
     12,
     12
    ],
    "relators": [
     "y^-1 * x^-1 * y^-1",
     "x^6",
     "y * z^-1"
    ],
    "order": 12
   }
  ],
  "systole": 3.325772
 },
 {
  "label": "T5.14",
  "genus": 5,
  "order": 22,
  "signature": [
   2,
   11,
   22
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * z * y",
   "y^-1 * z^2 * y^-8"
  ],
  "aliases": [
   "T5.14",
   "T5.30"
  ],
  "triangleAliases": [
   {
    "label": "T5.30",
    "signature": [
     11,
     11,
     11
    ],
    "relators": [
     "x^-2 * y^-1",
     "y^-3 * x * y^-2",
     "x * z^-1"
    ],
    "order": 11
   }
  ],
  "name": "Wiman type I, genus 5",
  "systole": 3.379042
 },
 {
  "label": "T5.8",
  "genus": 5,
  "order": 40,
  "signature": [
   2,
   4,
   20
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-6 * x * y^-1 * z^-3"
  ],
  "aliases": [
   "T5.8",
   "T5.16",
   "T5.26"
  ],
  "triangleAliases": [
   {
    "label": "T5.16",
    "signature": [
     2,
     20,
     20
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^-1 * z * y^-8"
    ],
    "order": 20
   },
   {
    "label": "T5.26",
    "signature": [
     4,
     4,
     10
    ],
    "relators": [
     "x * y * z",
     "z * x^-1 * y^-1",
     "x^4",
     "z^2 * y^-1 * x * z^2"
    ],
    "order": 20
   }
  ],
  "name": "Wiman type II, genus 5",
  "systole": 3.454974
 },
 {
  "label": "T5.19",
  "genus": 5,
  "order": 48,
  "signature": [
   3,
   4,
   4
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "y^4",
   "z^4",
   "y * z^-1 * x^-1 * y * z^-1"
  ],
  "aliases": [
   "T5.19"
  ],
  "systole": 4.126874
 },
 {
  "label": "T5.20",
  "genus": 5,
  "order": 48,
  "signature": [
   3,
   4,
   4
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "y^4",
   "z^4",
   "y * z^-1 * x^-1 * y^-1 * z"
  ],
  "aliases": [
   "T5.20"
  ],
  "systole": 4.126874
 },
 {
  "label": "T5.3",
  "genus": 5,
  "order": 160,
  "signature": [
   2,
   4,
   5
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "z^-2 * x * y * z^-2",
   "(y * z^-1)^4"
  ],
  "aliases": [
   "T5.3",
   "T5.9"
  ],
  "triangleAliases": [
   {
    "label": "T5.9",
    "signature": [
     2,
     5,
     5
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "y^-5",
     "z * y * x * y^-1 * z^-1 * x",
     "z^-2 * x * y * z^-2"
    ],
    "order": 80
   }
  ],
  "systole": 4.2451
 },
 {
  "label": "T5.2",
  "genus": 5,
  "order": 120,
  "signature": [
   2,
   3,
   10
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "(y * z^-2 * x * z)^2"
  ],
  "aliases": [
   "T5.2",
   "T5.18"
  ],
  "triangleAliases": [
   {
    "label": "T5.18",
    "signature": [
     3,
     3,
     5
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^3",
     "x^-1 * z * y^-1 * x * z^2",
     "z^2 * y^-1 * x^-1 * z^2"
    ],
    "order": 60
   }
  ],
  "systole": 4.2451
 },
 {
  "label": "T5.31",
  "genus": 5,
  "order": 11,
  "signature": [
   11,
   11,
   11
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "z * x^-1 * z",
   "y^-2 * x * y^-1"
  ],
  "aliases": [
   "T5.31"
  ],
  "systole": 4.330197
 },
 {
  "label": "T5.5",
  "genus": 5,
  "order": 64,
  "signature": [
   2,
   4,
   8
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "z * y * x * y^-1 * z^-1 * x",
   "(y * z^-1)^4"
  ],
  "aliases": [
   "T5.5",
   "T5.12",
   "T5.23",
   "T5.27"
  ],
  "triangleAliases": [
   {
    "label": "T5.12",
    "signature": [
     2,
     8,
     8
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "(y * z^-1)^2",
     "z * y * x * y^-1 * z^-1 * x"
    ],
    "order": 32
   },
   {
    "label": "T5.23",
    "signature": [
     4,
     4,
     4
    ],
    "relators": [
     "x * y * z",
     "x^4",
     "(x * y^-1)^2",
     "y^4",
     "z^4",
     "z^-2 * x^-1 * z * y^-1"
    ],
    "order": 32
   },
   {
    "label": "T5.27",
    "signature": [
     4,
     8,
     8
    ],
    "relators": [
     "x * y * z",
     "y * x^-1 * z",
     "x^4",
     "(y * z^-1)^2"
    ],
    "order": 16
   }
  ],
  "systole": 4.513536
 },
 {
  "label": "T5.4",
  "genus": 5,
  "order": 96,
  "signature": [
   2,
   4,
   6
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "z^6",
   "z * y * z^-1 * x * y^-1 * z^-2 * x"
  ],
  "aliases": [
   "T5.4",
   "T5.10",
   "T5.21"
  ],
  "triangleAliases": [
   {
    "label": "T5.10",
    "signature": [
     2,
     6,
     6
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "y^6",
     "(y * z^-1 * y)^2",
     "z * y * x * y^-1 * z^-1 * x"
    ],
    "order": 48
   },
   {
    "label": "T5.21",
    "signature": [
     3,
     6,
     6
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "x^-1 * y^-1 * x * z",
     "(y * z^-1)^2"
    ],
    "order": 24
   }
  ],
  "systole": 4.584863
 },
 {
  "label": "T5.11",
  "genus": 5,
  "order": 30,
  "signature": [
   2,
   6,
   15
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * y^-2 * z^-1 * y",
   "y^6",
   "z^-2 * x * y^-1 * z^-2"
  ],
  "aliases": [
   "T5.11",
   "T5.22"
  ],
  "triangleAliases": [
   {
    "label": "T5.22",
    "signature": [
     3,
     15,
     15
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "x * z * y",
     "y^-4 * z"
    ],
    "order": 15
   }
  ],
  "systole": 4.680721
 },
 {
  "label": "T5.1",
  "genus": 5,
  "order": 192,
  "signature": [
   2,
   3,
   8
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "z^8",
   "z^3 * y * z^-1 * x * z * y^-1 * x * y^-1 * z^-2 * x"
  ],
  "aliases": [
   "T5.1",
   "T5.6",
   "T5.13",
   "T5.17",
   "T5.24",
   "T5.28"
  ],
  "triangleAliases": [
   {
    "label": "T5.6",
    "signature": [
     2,
     4,
     8
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "y^4",
     "x * z * y^-2 * z^-2 * y",
     "z^8"
    ],
    "order": 64
   },
   {
    "label": "T5.13",
    "signature": [
     2,
     8,
     8
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * y^-2 * z^-1 * y",
     "x * z * y^-1 * z^-2",
     "y^8"
    ],
    "order": 32
   },
   {
    "label": "T5.17",
    "signature": [
     3,
     3,
     4
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^3",
     "z^4",
     "z * y^-1 * z^-1 * x^-1 * z * y * x"
    ],
    "order": 96
   },
   {
    "label": "T5.24",
    "signature": [
     4,
     4,
     4
    ],
    "relators": [
     "x * y * z",
     "x^4",
     "y^4",
     "z^4",
     "y * x^-2 * z * x^-1",
     "z^-1 * y * x^-1 * y^2"
    ],
    "order": 32
   },
   {
    "label": "T5.28",
    "signature": [
     4,
     8,
     8
    ],
    "relators": [
     "x * y * z",
     "x * z * y",
     "x^4",
     "z^-1 * y^2 * z^-1"
    ],
    "order": 16
   }
  ],
  "systole": 4.896905
 },
 {
  "label": "T6.4",
  "genus": 6,
  "order": 56,
  "signature": [
   2,
   4,
   14
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-9 * x * y * z^-4"
  ],
  "aliases": [
   "T6.4",
   "T6.12",
   "T6.19",
   "T6.30"
  ],
  "triangleAliases": [
   {
    "label": "T6.12",
    "signature": [
     2,
     14,
     14
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^14"
    ],
    "order": 28
   },
   {
    "label": "T6.19",
    "signature": [
     4,
     4,
     7
    ],
    "relators": [
     "x * y * z",
     "z * x^-1 * y^-1",
     "x^4",
     "z^3 * y * x * z^3"
    ],
    "order": 28
   },
   {
    "label": "T6.30",
    "signature": [
     7,
     14,
     14
    ],
    "relators": [
     "y^-1 * x^-1 * y^-1",
     "x^-7",
     "y * z^-1"
    ],
    "order": 14
   }
  ],
  "systole": 3.379952
 },
 {
  "label": "T6.11",
  "genus": 6,
  "order": 26,
  "signature": [
   2,
   13,
   26
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * z * y",
   "y^13"
  ],
  "aliases": [
   "T6.11",
   "T6.31"
  ],
  "triangleAliases": [
   {
    "label": "T6.31",
    "signature": [
     13,
     13,
     13
    ],
    "relators": [
     "x^-2 * y^-1",
     "y^-4 * x * y^-2",
     "x * z^-1"
    ],
    "order": 13
   }
  ],
  "name": "Wiman type I, genus 6",
  "systole": 3.42111
 },
 {
  "label": "T6.5",
  "genus": 6,
  "order": 48,
  "signature": [
   2,
   4,
   24
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-8 * x * y^-1 * z^-3"
  ],
  "aliases": [
   "T6.5",
   "T6.13",
   "T6.20"
  ],
  "triangleAliases": [
   {
    "label": "T6.13",
    "signature": [
     2,
     24,
     24
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^-1 * z^3 * y^-8"
    ],
    "order": 24
   },
   {
    "label": "T6.20",
    "signature": [
     4,
     4,
     12
    ],
    "relators": [
     "x * y * z",
     "z * x^-1 * y^-1",
     "x^4",
     "z^2 * y * x^-1 * z^3"
    ],
    "order": 24
   }
  ],
  "name": "Wiman type II, genus 6",
  "systole": 3.476679
 },
 {
  "label": "T6.2",
  "genus": 6,
  "order": 120,
  "signature": [
   2,
   4,
   6
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(z^-1 * y)^3",
   "z^6"
  ],
  "aliases": [
   "T6.2"
  ],
  "systole": 3.950874
 },
 {
  "label": "T6.7",
  "genus": 6,
  "order": 48,
  "signature": [
   2,
   6,
   8
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "(y * z^-1)^2",
   "y^6",
   "z^8"
  ],
  "aliases": [
   "T6.7",
   "T6.17",
   "T6.23"
  ],
  "triangleAliases": [
   {
    "label": "T6.17",
    "signature": [
     3,
     8,
     8
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y * x^-1 * z",
     "y^-8"
    ],
    "order": 24
   },
   {
    "label": "T6.23",
    "signature": [
     4,
     6,
     6
    ],
    "relators": [
     "x * y * z",
     "y * x^-1 * z",
     "x^4",
     "y^6"
    ],
    "order": 24
   }
  ],
  "systole": 4.188532
 },
 {
  "label": "T6.8",
  "genus": 6,
  "order": 48,
  "signature": [
   2,
   6,
   8
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^6",
   "(y * z^-1 * y)^2",
   "z^2 * y^2 * x * z"
  ],
  "aliases": [
   "T6.8",
   "T6.22"
  ],
  "triangleAliases": [
   {
    "label": "T6.22",
    "signature": [
     4,
     6,
     6
    ],
    "relators": [
     "x * y * z",
     "x^4",
     "z * y^-1 * x * z",
     "y^2 * x * z^-1"
    ],
    "order": 24
   }
  ],
  "systole": 4.218425
 },
 {
  "label": "T6.27",
  "genus": 6,
  "order": 15,
  "signature": [
   5,
   15,
   15
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "y^-2 * z",
   "x^-5"
  ],
  "aliases": [
   "T6.27"
  ],
  "systole": 4.298732
 },
 {
  "label": "T6.29",
  "genus": 6,
  "order": 14,
  "signature": [
   7,
   14,
   14
  ],
  "relators": [
   "x * y * z",
   "y * x^-1 * y",
   "z^2 * x^-1 * z^2"
  ],
  "aliases": [
   "T6.29"
  ],
  "systole": 4.334994
 },
 {
  "label": "T6.32",
  "genus": 6,
  "order": 13,
  "signature": [
   13,
   13,
   13
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "z * x^-1 * z",
   "y * x^-2 * y^2"
  ],
  "aliases": [
   "T6.32"
  ],
  "systole": 4.403561
 },
 {
  "label": "T6.16",
  "genus": 6,
  "order": 21,
  "signature": [
   3,
   7,
   21
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "x * z * y",
   "y^-1 * z * y^-3 * z^2"
  ],
  "aliases": [
   "T6.16"
  ],
  "systole": 4.527226
 },
 {
  "label": "T6.1",
  "genus": 6,
  "order": 150,
  "signature": [
   2,
   3,
   10
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "x * z * y * x * y^-1 * z^-1 * x * y^-1 * z^-1",
   "z^-5 * x * y^-2 * z^-4"
  ],
  "aliases": [
   "T6.1",
   "T6.6",
   "T6.14",
   "T6.25"
  ],
  "triangleAliases": [
   {
    "label": "T6.6",
    "signature": [
     2,
     5,
     10
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "y^-5",
     "x * z * y^-1 * z^-2"
    ],
    "order": 50
   },
   {
    "label": "T6.14",
    "signature": [
     3,
     3,
     5
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^3",
     "z * x^-1 * y^-1 * x * y^-1 * x",
     "z^2 * y^-1 * x^-1 * z^2"
    ],
    "order": 75
   },
   {
    "label": "T6.25",
    "signature": [
     5,
     5,
     5
    ],
    "relators": [
     "x * y * z",
     "x * z * y",
     "x^-5",
     "y^-5"
    ],
    "order": 25
   }
  ],
  "systole": 4.603183
 },
 {
  "label": "T6.18",
  "genus": 6,
  "order": 18,
  "signature": [
   3,
   18,
   18
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "x * z * y",
   "y^-5 * z"
  ],
  "aliases": [
   "T6.18"
  ],
  "systole": 4.710983
 },
 {
  "label": "T6.3",
  "genus": 6,
  "order": 72,
  "signature": [
   2,
   4,
   9
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-2)^2",
   "z^-4 * x * y * z^-4"
  ],
  "aliases": [
   "T6.3",
   "T6.9"
  ],
  "triangleAliases": [
   {
    "label": "T6.9",
    "signature": [
     2,
     9,
     9
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * y^-2 * z^-2",
     "y^9"
    ],
    "order": 36
   }
  ],
  "systole": 4.74604
 },
 {
  "label": "T6.21",
  "genus": 6,
  "order": 20,
  "signature": [
   4,
   5,
   20
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "x^4",
   "y^-5"
  ],
  "aliases": [
   "T6.21"
  ],
  "systole": 4.786489
 },
 {
  "label": "T6.24",
  "genus": 6,
  "order": 16,
  "signature": [
   4,
   16,
   16
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "x^4",
   "z^-2 * y * z^-1"
  ],
  "aliases": [
   "T6.24"
  ],
  "systole": 4.804235
 },
 {
  "label": "T6.10",
  "genus": 6,
  "order": 30,
  "signature": [
   2,
   10,
   15
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * y^-2 * z^-1 * y",
   "z * y^-2 * z^2"
  ],
  "aliases": [
   "T6.10",
   "T6.26"
  ],
  "triangleAliases": [
   {
    "label": "T6.26",
    "signature": [
     5,
     15,
     15
    ],
    "relators": [
     "x * y * z",
     "x * z * y",
     "y^-2 * x * y^-1",
     "z^-2 * x * z^-1"
    ],
    "order": 15
   }
  ],
  "systole": 4.836273
 },
 {
  "label": "T6.28",
  "genus": 6,
  "order": 14,
  "signature": [
   7,
   14,
   14
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "y^-1 * x^2 * y^-1",
   "z^-2 * y * z^-1"
  ],
  "aliases": [
   "T6.28"
  ],
  "systole": 4.938763
 },
 {
  "label": "T6.15",
  "genus": 6,
  "order": 39,
  "signature": [
   3,
   3,
   13
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "y^3",
   "z^-2 * x^-1 * y^-1 * z^-1"
  ],
  "aliases": [
   "T6.15",
   "T6.33"
  ],
  "triangleAliases": [
   {
    "label": "T6.33",
    "signature": [
     13,
     13,
     13
    ],
    "relators": [
     "x * y * z",
     "x * z * y",
     "x^3 * y^-1",
     "y^3 * z^-1"
    ],
    "order": 13
   }
  ],
  "systole": 4.965682
 },
 {
  "label": "T7.4",
  "genus": 7,
  "order": 64,
  "signature": [
   2,
   4,
   16
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-6 * x * z^5 * y^-1 * z^-4"
  ],
  "aliases": [
   "T7.4",
   "T7.12",
   "T7.24",
   "T7.32"
  ],
  "triangleAliases": [
   {
    "label": "T7.12",
    "signature": [
     2,
     16,
     16
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^16"
    ],
    "order": 32
   },
   {
    "label": "T7.24",
    "signature": [
     4,
     4,
     8
    ],
    "relators": [
     "x * y * z",
     "z * x^-1 * y^-1",
     "x^4",
     "z^4 * y^-1 * x^-1 * z^3"
    ],
    "order": 32
   },
   {
    "label": "T7.32",
    "signature": [
     8,
     16,
     16
    ],
    "relators": [
     "y^-1 * x^-1 * y^-1",
     "x^-8",
     "y * z^-1"
    ],
    "order": 16
   }
  ],
  "systole": 3.414641
 },
 {
  "label": "T7.11",
  "genus": 7,
  "order": 30,
  "signature": [
   2,
   15,
   30
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * z * y",
   "y^15"
  ],
  "aliases": [
   "T7.11",
   "T7.35"
  ],
  "triangleAliases": [
   {
    "label": "T7.35",
    "signature": [
     15,
     15,
     15
    ],
    "relators": [
     "x^-2 * y^-1",
     "y^-5 * x * y^-2",
     "x * z^-1"
    ],
    "order": 15
   }
  ],
  "name": "Wiman type I, genus 7",
  "systole": 3.447309
 },
 {
  "label": "T7.5",
  "genus": 7,
  "order": 56,
  "signature": [
   2,
   4,
   28
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "(y * z^-1)^2",
   "z^-9 * x * y^-1 * z^-4"
  ],
  "aliases": [
   "T7.5",
   "T7.14",
   "T7.26"
  ],
  "triangleAliases": [
   {
    "label": "T7.14",
    "signature": [
     2,
     28,
     28
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * z * y",
     "y^13 * z^-1"
    ],
    "order": 28
   },
   {
    "label": "T7.26",
    "signature": [
     4,
     4,
     14
    ],
    "relators": [
     "x * y * z",
     "z * x^-1 * y^-1",
     "x^4",
     "z^3 * y * x^-1 * z^3"
    ],
    "order": 28
   }
  ],
  "name": "Wiman type II, genus 7",
  "systole": 3.489699
 },
 {
  "label": "T7.31",
  "genus": 7,
  "order": 18,
  "signature": [
   6,
   9,
   18
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "y^-2 * x^-1 * z",
   "x^6"
  ],
  "aliases": [
   "T7.31"
  ],
  "systole": 4.32851
 },
 {
  "label": "T7.34",
  "genus": 7,
  "order": 16,
  "signature": [
   8,
   16,
   16
  ],
  "relators": [
   "x * y * z",
   "y * x^-1 * y",
   "z^2 * x^-2 * z^2"
  ],
  "aliases": [
   "T7.34"
  ],
  "systole": 4.394139
 },
 {
  "label": "T7.7",
  "genus": 7,
  "order": 54,
  "signature": [
   2,
   6,
   9
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * y^-2 * z^-1 * y",
   "y^6",
   "z^-4 * x * y * z^-4"
  ],
  "aliases": [
   "T7.7",
   "T7.20"
  ],
  "triangleAliases": [
   {
    "label": "T7.20",
    "signature": [
     3,
     9,
     9
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "x * z * y",
     "y^2 * z^-1 * y^4 * z^-2"
    ],
    "order": 27
   }
  ],
  "systole": 4.500667
 },
 {
  "label": "T7.18",
  "genus": 7,
  "order": 24,
  "signature": [
   3,
   8,
   24
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "x * z * y",
   "y^-2 * z * y^-3 * z^2"
  ],
  "aliases": [
   "T7.18"
  ],
  "systole": 4.586897
 },
 {
  "label": "T7.22",
  "genus": 7,
  "order": 32,
  "signature": [
   4,
   4,
   8
  ],
  "relators": [
   "x * y * z",
   "x^4",
   "y^4",
   "(x * z^-1)^2",
   "z^-1 * y * x^-1 * y^2",
   "z * y * x^-1 * z^2"
  ],
  "aliases": [
   "T7.22"
  ],
  "systole": 4.595993
 },
 {
  "label": "T7.23",
  "genus": 7,
  "order": 32,
  "signature": [
   4,
   4,
   8
  ],
  "relators": [
   "x * y * z",
   "x^4",
   "y^4",
   "y * x^-2 * z * x^-1",
   "z^-1 * y * x^-1 * y^2",
   "z * y * x^-1  * z^2"
  ],
  "aliases": [
   "T7.23"
  ],
  "systole": 4.595993
 },
 {
  "label": "T7.9",
  "genus": 7,
  "order": 42,
  "signature": [
   2,
   6,
   21
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "x * y^-2 * z^-1 * y",
   "y^6",
   "z^2 * y * z^-1 * x * z^3"
  ],
  "aliases": [
   "T7.9",
   "T7.21"
  ],
  "triangleAliases": [
   {
    "label": "T7.21",
    "signature": [
     3,
     21,
     21
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "x * z * y",
     "y^-1 * z * y^-4 * z"
    ],
    "order": 21
   }
  ],
  "systole": 4.729137
 },
 {
  "label": "T7.16",
  "genus": 7,
  "order": 48,
  "signature": [
   3,
   4,
   6
  ],
  "relators": [
   "x^3",
   "x * y * z",
   "y^4",
   "z^-1 * y * x^-1 * y^2",
   "z^-1 * x^-1 * y^-1 * x * z * y^-1"
  ],
  "aliases": [
   "T7.16"
  ],
  "systole": 4.760285
 },
 {
  "label": "T7.27",
  "genus": 7,
  "order": 24,
  "signature": [
   4,
   6,
   12
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "x^4",
   "y^6"
  ],
  "aliases": [
   "T7.27"
  ],
  "systole": 4.863047
 },
 {
  "label": "T7.30",
  "genus": 7,
  "order": 18,
  "signature": [
   6,
   9,
   18
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "z^-2 * x * z^-1",
   "y * x^-2 * y^2"
  ],
  "aliases": [
   "T7.30"
  ],
  "systole": 4.925621
 },
 {
  "label": "T7.28",
  "genus": 7,
  "order": 20,
  "signature": [
   4,
   10,
   20
  ],
  "relators": [
   "x * y * z",
   "x * z * y",
   "x^4",
   "y^-3 * z^2"
  ],
  "aliases": [
   "T7.28"
  ],
  "systole": 5.091925
 },
 {
  "label": "T7.2",
  "genus": 7,
  "order": 144,
  "signature": [
   2,
   3,
   12
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "y * x * z^2 * y * x * y^-1 * z^-2 * x * z"
  ],
  "aliases": [
   "T7.2",
   "T7.8",
   "T7.15",
   "T7.17",
   "T7.29"
  ],
  "triangleAliases": [
   {
    "label": "T7.8",
    "signature": [
     2,
     6,
     12
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "y^6",
     "(y * z^-1 * y)^2",
     "y * z^-1 * x * y^-1 * z^-2"
    ],
    "order": 48
   },
   {
    "label": "T7.15",
    "signature": [
     3,
     3,
     6
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^3",
     "z^6",
     "z^-1 * x^-1 * y * x^-1 * y^-1 * x * y^-1"
    ],
    "order": 72
   },
   {
    "label": "T7.17",
    "signature": [
     3,
     4,
     12
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^4",
     "z^-1 * y * x^-1 * y^2",
     "z^-2 * x^-1 * z * y^-1"
    ],
    "order": 36
   },
   {
    "label": "T7.29",
    "signature": [
     6,
     6,
     6
    ],
    "relators": [
     "x * y * z",
     "x^-1 * y^-1 * x * z",
     "z^-1 * y * x * y^-1"
    ],
    "order": 24
   }
  ],
  "systole": 5.106747
 },
 {
  "label": "T7.6",
  "genus": 7,
  "order": 54,
  "signature": [
   2,
   6,
   9
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^6",
   "y * z^-1 * y^2 * x * z"
  ],
  "aliases": [
   "T7.6",
   "T7.19"
  ],
  "triangleAliases": [
   {
    "label": "T7.19",
    "signature": [
     3,
     9,
     9
    ],
    "relators": [
     "x^3",
     "x * y * z",
     "y^-2 * x * z"
    ],
    "order": 27
   }
  ],
  "systole": 5.160518
 },
 {
  "label": "T7.3",
  "genus": 7,
  "order": 64,
  "signature": [
   2,
   4,
   16
  ],
  "relators": [
   "x^2",
   "x * y * z",
   "y^4",
   "x * z * y^-2 * z^-2 * y",
   "z^-2 * x * z * y^-1 * z^-4"
  ],
  "aliases": [
   "T7.3",
   "T7.13",
   "T7.25",
   "T7.33"
  ],
  "triangleAliases": [
   {
    "label": "T7.13",
    "signature": [
     2,
     16,
     16
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "x * y^-2 * z^-1 * y",
     "x * z * y^-1 * z^-2",
     "y^6 * z^-2"
    ],
    "order": 32
   },
   {
    "label": "T7.25",
    "signature": [
     4,
     4,
     8
    ],
    "relators": [
     "x * y * z",
     "x^4",
     "y^4",
     "y * x^-2 * z * x^-1",
     "z^-1 * y * x^-1 * y^2",
     "y^-1 * z^-1 * x^-1 * z^2"
    ],
    "order": 32
   },
   {
    "label": "T7.33",
    "signature": [
     8,
     16,
     16
    ],
    "relators": [
     "x * y * z",
     "x * z * y",
     "z^-1 * y^2 * z^-1",
     "x^-3 * y^2"
    ],
    "order": 16
   }
  ],
  "systole": 5.564778
 },
 {
  "label": "T7.1",
  "genus": 7,
  "order": 504,
  "signature": [
   2,
   3,
   7
  ],
  "relators": [
   "x^2",
   "y^3",
   "x * y * z",
   "z^-3 * x * y * z^-3",
   "y * z^-1 * x * z * y * z^-1 * x * z^2 * y * z^-2 * y * z^-2 * x * z^2"
  ],
  "aliases": [
   "T7.1",
   "T7.10"
  ],
  "triangleAliases": [
   {
    "label": "T7.10",
    "signature": [
     2,
     7,
     7
    ],
    "relators": [
     "x^2",
     "x * y * z",
     "z * y * x * y^-1 * z^-1 * x",
     "y^-7",
     "x * y^-3 * z^-1 * y * z^-1"
    ],
    "order": 56
   }
  ],
  "name": "Macbeath surface",
  "systole": 5.796299
 }
];
