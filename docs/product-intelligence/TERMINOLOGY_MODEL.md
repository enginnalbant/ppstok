# Multilingual Terminology Model

## Purpose
Industrial and studio catalogs in Aurolis mix Turkish, English, abbreviations, and DIN/ISO technical codes. The Terminology Model preserves technical precision while unifying equivalent expressions across languages.

## Extraction Layers
1. **Text Normalization**: Converts Turkish diacritics (`ç, ğ, ı, İ, ö, ş, ü`) into canonical search forms while keeping `original_name` untouched.
2. **Compound Technical Expressions**: Matched before single tokens so multi-word descriptors (`bombe başlı` / `pan head`, `havşa başlı` / `countersunk`, `silindir başlı` / `imbus`, `altı köşe` / `hex nut`, `yay seti` / `spring set`, `paslanmaz çelik` / `stainless steel`) resolve cleanly without splitting semantics.
3. **Standard & Metric Parsers**: Deterministic parsers extract `DIN <digits>`, `ISO <digits>`, metric `M<dia>x<len>` (`M6x20`, `M8x30`, `M10x40`), and single diameters (`M8`, `M10`) with provenance tags (`regex:standard-code`, `regex:metric-mxn`).
4. **Unknown Term Detection**: Unrecognized non-numeric tokens are surfaced to the Learning & Feedback workspace as candidate terminology for human verification rather than silently dropped.
