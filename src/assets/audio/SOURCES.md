# Where the recordings come from

`field.ogg` holds every blow, hoof, arrow, cheer and surrounding of the game end to end; `field.json` says where each begins.
Both are written by `scripts/sound/build.py`, which layers, tunes and levels these recordings:

| Folder for the script | Package | Licence |
|---|---|---|
| `impact/` | Kenney, Impact Sounds (github.com/Boyquotes/kenney-impact-sounds-for-godot) | CC0 1.0 |
| `rpg/` | Kenney, RPG Audio (github.com/Boyquotes/kenney-rpg-audio-for-godot) | CC0 1.0 |
| `gse/` | npm `game-sound-effects`, folder `package/` (OpenGameArt and FSD50K authors, CC0 clips only) | CC0 1.0 |
| `sfx/` | npm `@fastmotion/sfx`, folder `package/` (SFX Kit by Wyzowl) | CC0 1.0 |

CC0 asks for no credit; they are named here in thanks. No recording is taken from another game.
Music and signals are still worked out by `src/audio/synth.ts`.
