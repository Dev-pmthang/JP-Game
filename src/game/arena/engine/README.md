# Arena engine

These modules come from the owner's Momo-Kana project (branch `feature/kho-nhan-vat`,
commit `6c43159`) and are kept in their original JavaScript, so later changes
there can be carried over file by file. The `.d.ts` file next to each one is
the typed surface the rest of the game uses. ESLint skips this folder.

| File | What it draws |
| --- | --- |
| `paper.js` | A full-body painting cut into body, forearms and weapon, moved by joints, with hair and cloth that trail the body. |
| `stage.js` | The shrine painting laid out in depth: far view, gate, trees and lanterns. |
| `fx.js` | Effects of ordinary blows: sword waves, star shots, impacts, petals. |
| `cine.js` | Set pieces of skills, ultimates and finishers. |
| `power.js` | The four moves of a fighter painted in one piece, drawn from its two colours, its shape and what its air fills with. Unchanged. |
| `mesh.js` | Shared maths. |

Changes made here, compared with the source:

- `paper.js`: a `flip` argument mirrors a fighter (scale, shadow, hair lag, lighting, weapon tip), so either fighter can stand on either side.
- `paper.js`: a painting in one piece swings what stands out from its trunk, strides, breathes and turns in depth (`solo`), instead of only leaning.
- `stage.js`: the layers are loaded from addresses given by the caller instead of `/art/`.
- `mesh.js`: only the maths the four modules use.

`paper.js` `framed`: a fighter whose cut-out data has `frames` shows cells of a sheet of drawn poses. `set` picks the cell from the clip and its time (or the hit time); while a drawn pose shows, the mesh is held rigid, and standing still it sways like any painting in one piece. After-images are off for these fighters, since the frames carry their own effects.
