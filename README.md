# Actually Better Roofs — 0.1.0 prototype

Foundry V14.369+; system agnostic. Requires Mini Region Tweaks 0.4.1+ for roof rendering. This is a surface setup helper, not a replacement renderer. No dependency on The System.

## Install
Use the Foundry Add-on Modules installer with:
https://raw.githubusercontent.com/halcyonstar85/actually-better-roofs/main/module.json

Enable this module and Mini Region Tweaks in the world.

## Use
1. Back up the scene first.
2. Open a multilevel scene as GM. Region Controls contains two buttons: Detect surfaces (house) and Configure selected regions (layers).
3. Detect surfaces: choose the lowest viewing level and the level with artwork. Classify the numbered transparent image components as roof, upper floor, or skip. Preview bounding boxes, confirm creation. Inspect boundaries and all upper artwork before player testing.
4. Manual: draw accurate roof/floor polygons using Foundry Region Controls, select them, then click Configure selected regions. Choose the ground level, artwork level, and type. It applies the preset from the supplied working example.

The helper adds the artwork level to visibility of lower levels in the chosen range. It preserves walls, tiles, lighting and stairs; it refuses to repurpose selected regions with unrelated behaviors. Generated regions are saved scene documents and remain after disabling this helper. Mini Region Tweaks must remain active for its roof extension to function. Export a backup to reverse changes. It does not automatically identify roofs by semantics, create inverted holes, process foreground images or tiles in the detector, handle transformed textures, or split connected imagery. Manual mode supports hand-drawn regions for those cases. Rectangular detection bounds can be inaccurate for angled or concave shapes. No live Foundry testing performed.

## Development
Initial prototype. Planned improvements: mixed-elevation terrain, independent building-floor visibility, improved surface detection and classification, reversible configuration. The main branch is the development distribution; versions are bumped in module.json.

## Experimental Interior Visibility (0.1.6)
Draw a dedicated empty Region around the enclosed interior, select it, and use the Interior Visibility door icon in Region Controls. Select the actual floor level. Repeat on the same region to remove its interior flag. No roof, floor or stair document is edited. Each client suppresses Mini Region Tweaks' roof-reveal flag locally while all its viewing tokens are inside marked interiors on their viewed level, and restores it on exit. Ordinary vision and explored fog remain intact. This is experimental: Mini Region Tweaks does not expose a documented per-client switch, so its render-cache behavior needs live verification. If the local override is unsupported, the module reports a warning rather than changing shared documents. Disable the module or remove the interior flag to stop this behavior.
