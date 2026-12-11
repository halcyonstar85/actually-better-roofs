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


## Interior Visibility (0.1.9)
Draw a dedicated empty Region around the enclosed interior, select it, and use the Interior Visibility door icon in Region Controls. Select the actual floor level. Repeat on the same region to remove its interior flag. While all viewing tokens on a client are inside marked interiors, the module locally suppresses higher-level background/foreground textures exposed by Foundry's primary canvas group. This applies to the entire client view, including upper-level outdoor artwork outside the building. Current and lower-level artwork, shared level visibility, fog, walls, staircases and roof behavior documents are not changed. On exit the original renderable states are restored. Existing marked interiors require no migration. The renderer integration requires live verification; use the API interiorStatus() to inspect matched level textures and errors.
