# Blender models

`MAKEHUMAN=<folder> python rakit.py valtara <out>` (needs `bpy`, `numpy`, `scipy`, `pillow`) builds a soldier and writes
`<out>/game/*`, which goes into `public/kits/`. `potret.py <out> valtara picture.png serong kepala` renders it.

- `manusia.py` body on the game's skeleton, `kulit.py` face, hands, eyes and beard, `badan_prajurit.py` clothes fitted to the body
- `lembar.py` mail, lamellar, leather, wool, plate, wood; `valtara.py` the pieces of the set; `kemas.py` the file format

Sources: the human base mesh, its shapes and the skin and eye pictures are from MakeHuman, released by its authors as
CC0 1.0 (public domain). Everything worn or carried is original to this project.
