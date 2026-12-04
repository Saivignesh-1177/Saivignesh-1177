# Fonts: what they are and where they came from

Every font file in this folder is a byte-for-byte copy of the Latin subset published in a pinned
[Fontsource](https://fontsource.org/) npm package, renamed only to drop `-latin` from the file name.
Each was checked against the package tarball on 2026-12-03 (SHA-256 below, and the package's npm integrity hash).
Nothing is fetched from a font service at run time; the pages load these files from this folder.

All four families are under the SIL Open Font License 1.1. The licence text kept beside them is the one shipped in
the font's package, except Instrument Serif and Source Serif 4, whose files here carry the upstream project's own
copyright line (the Fontsource copy of Source Serif 4's licence names "Google Inc." as its first line, which is not
the font's copyright holder).

| File | Font | Version (name table) | Copied from | SHA-256 | Licence |
|---|---|---|---|---|---|
| `ibm-plex-mono-400-normal.woff2` | IBM Plex Mono Regular | Version 2.3 | `@fontsource/ibm-plex-mono@5.3.0` → `files/ibm-plex-mono-latin-400-normal.woff2` | `08949f728dc52d528e69b1667d15c89a5686a4ee9a296ff90983985f99c380f7` | [OFL-IBMPlexMono.txt](OFL-IBMPlexMono.txt) |
| `ibm-plex-mono-500-normal.woff2` | IBM Plex Mono Medium Regular | Version 2.3 | `@fontsource/ibm-plex-mono@5.3.0` → `files/ibm-plex-mono-latin-500-normal.woff2` | `01d285447409c8a588692162439a038b8cbd7871309ee20267b0d2d91c6e8e22` | [OFL-IBMPlexMono.txt](OFL-IBMPlexMono.txt) |
| `ibm-plex-sans-400-normal.woff2` | IBM Plex Sans Regular | Version 3.201 | `@fontsource/ibm-plex-sans@5.3.0` → `files/ibm-plex-sans-latin-400-normal.woff2` | `3b646991d30055a93a4ecc499713d4347953a74a947ecab435ab72070cbdab0e` | [OFL-IBMPlexSans.txt](OFL-IBMPlexSans.txt) |
| `ibm-plex-sans-600-normal.woff2` | IBM Plex Sans SemiBold Regular | Version 3.201 | `@fontsource/ibm-plex-sans@5.3.0` → `files/ibm-plex-sans-latin-600-normal.woff2` | `8960851d691c054ed38e259bdcf1a6190d157b4203ed5bb32c632a863fb8ec2f` | [OFL-IBMPlexSans.txt](OFL-IBMPlexSans.txt) |
| `instrument-serif-400-italic.woff2` | Instrument Serif Italic | Version 1.000 | `@fontsource/instrument-serif@5.3.0` → `files/instrument-serif-latin-400-italic.woff2` | `5a51946dfffa82972bc98745359c46761515641fda557c25116459a9f83da4a7` | [OFL-InstrumentSerif.txt](OFL-InstrumentSerif.txt) |
| `instrument-serif-400-normal.woff2` | Instrument Serif Regular | Version 1.000 | `@fontsource/instrument-serif@5.3.0` → `files/instrument-serif-latin-400-normal.woff2` | `5eb09b5ac0e28b67c2f041c8ba6d244604ca0c0980d65912ab2d47fed84ddc31` | [OFL-InstrumentSerif.txt](OFL-InstrumentSerif.txt) |
| `source-serif-4-400-italic.woff2` | Source Serif 4 Italic | Version 4.004 | `@fontsource/source-serif-4@5.3.1` → `files/source-serif-4-latin-400-italic.woff2` | `882b7c150c29f29d4f8daae6b8dcae8662aac7f28ca34b34615305154136ecfd` | [OFL-SourceSerif.txt](OFL-SourceSerif.txt) |
| `source-serif-4-400-normal.woff2` | Source Serif 4 Regular | Version 4.004 | `@fontsource/source-serif-4@5.3.1` → `files/source-serif-4-latin-400-normal.woff2` | `02194deb92d3975dd30e11a3824a1f1db32b48c93654e60560cb81ce8e7b5f95` | [OFL-SourceSerif.txt](OFL-SourceSerif.txt) |
| `source-serif-4-600-normal.woff2` | Source Serif 4 SemiBold Regular | Version 4.004 | `@fontsource/source-serif-4@5.3.1` → `files/source-serif-4-latin-600-normal.woff2` | `f2b7e1cf1d277b7608231868135648f8ad8e2b58d8e97ca088bee15dc357bee7` | [OFL-SourceSerif.txt](OFL-SourceSerif.txt) |

| Package | npm integrity |
|---|---|
| `@fontsource/ibm-plex-mono@5.3.0` | `sha512-eTgnZjZEGk1QtD3ZstF+Vclo2HLAni8YMy34/DxllwZvyz1lR/1RF/xTiAquOBO7MvqBx8D2Ig2WCPMVfdZu7Q==` |
| `@fontsource/ibm-plex-sans@5.3.0` | `sha512-CbE4CbbEEZJX860XyUiRpsksXIQR8Rp2XDva2VO53NJox9tVNtusrysd2x5YkUEY3ErQ66W1IiiQL8/wihhw5w==` |
| `@fontsource/instrument-serif@5.3.0` | `sha512-mDiaIg0u67sYV59fie92Wz4sM8UiVlbL7fLxnFPCKkX15DMASEnQTREbaP5S5/3DCcsoAOcQ0sV9E4AeY4QqYQ==` |
| `@fontsource/source-serif-4@5.3.1` | `sha512-cWcTCXjYYrgF9A67fThVir1VSc0lPEYmwQ6jA4pPt01s2MSCi/maINUcZoCzaqnU8fyUReDO97eGcBUkHgOeug==` |

To check a file: `npm pack @fontsource/<package>@<version>`, unpack it, and compare `package/files/<file>` with the
file here (`sha256sum`).
