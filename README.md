# Arcade

Ad-free games for your iPhone and Android tablet that keep working with no signal.

## Play on this PC

Double-click **Play on PC.bat**. Your browser opens the arcade at http://localhost:8080. Keep the black window open while you play, and close it when you're done.

On a computer you click to tap; in Arrow Cube you also drag to spin, right-drag (or Shift-drag) to move the shape around, and scroll to zoom. In Gem Swap drag a gem onto its neighbour (or click one, then the other), and in Car Park drag the cars. On the big boards in Hexit, Nonogram and Minesweeper the scroll wheel zooms. Keyboard shortcuts in every game: **H** shows a hint, **U** undoes a move (except in Gem Swap, where moves are for keeps, and Crossword, where they're letters). In Arrow Cube the arrow keys spin the cube.

## Put it on your iPhone

The arcade is live at **https://mailforfredclaus.github.io/Arcade/** (the capital A matters).

1. Open that address in Safari on the iPhone.
2. Tap **Share** (in iOS 26, tap **•••** first), then **Add to Home Screen**.
3. Open it once from the Home Screen while you have internet, until it says "Ready to play offline". After that it plays with no signal at all.

Always play from the Home Screen icon: it keeps its own saved progress, separate from Safari's. Deleting the icon deletes that progress.

## Put it on a Samsung tablet

1. Open the same address in Chrome or Samsung Internet on the tablet.
2. In Chrome tap **⋮**, then **Add to Home screen** and **Install**. In Samsung Internet tap **☰**, then **Add page to**, then **Home screen**.
3. Open it once from the new icon with internet, and leave it a minute to copy everything over. After that it plays with no signal.

**First Chair** is the game made for the tablet. It has a full-screen button in its top bar, which also holds the screen on its side.

To publish a change: run `node tools/build-sw.mjs`, then commit and push to GitHub. Phones pick up the new version the next time the arcade is opened with internet.

## RouteIQ · NFL Target Share and Offense

Open **NFL Target Share** from the Arcade home screen or visit [RouteIQ](https://mailforfredclaus.github.io/Arcade/games/target-share/). The app ranks quarterback and receiver pairs for the 2026 regular season. Pick either player to narrow the other list, or select a row to see the weekly numbers. Copy the leaderboard address to share your filters and sort order. Bookmarks stay on the device. Export CSV saves all matching rows.

**Target share** divides a player's targets from one quarterback by that quarterback's total passes with an identified receiver. Incomplete and intercepted passes with a target count. Two-point tries, sacks, spikes, plays that did not count, and throws by non-QBs are excluded. Filtering to a week or team changes the denominator. A receiver filter keeps it intact. The default minimum of 100 QB targets helps keep one-off throws out of the top spots. Select **Any QB volume** for all pairs.

Choosing a player or week removes the default cutoff. Any minimum you set yourself stays in effect until you reset the filters. With both players selected, tap a bar in the weekly chart to filter the rankings and CSV to that week. Tap it again for the full season. A short blue mark at 0% means the QB targeted only other receivers. A dash means the QB had no recorded targets that week.

[Offense](https://mailforfredclaus.github.io/Arcade/games/target-share/?view=offense) shows dropbacks, designed runs, scrambles, sacks, target depth, receiving positions and run directions. Choose a situational row to narrow the sample. Down, yards to go, quarter, score, field position, week and opponent carry across views. Each view can export its results to CSV.

**Player opportunities** count targets plus carries per 100 offensive plays. In league view, each player’s denominator is the filtered play count for their team. Traded players appear separately for each team. Scrambles count as carries for usage and as dropbacks for play calling. Team targets include trick plays by other passers. The Targets view uses actual throws by rostered QBs.

**QB coverage** distinguishes team context from a recorded passer. QB drives includes games with one QB playing 100% of offensive snaps plus drives where only one QB threw, took a sack or ran. This estimates the QB on unmarked handoffs. Mixed and unidentified drives outside full-snap games are excluded from QB samples. Full-snap games uses only confirmed games from the nflverse snap-count release, which can lag the play-by-play. All games in team views includes unattributed plays. Kneels, spikes, two-point tries and nullified plays are excluded.

[Compare](https://mailforfredclaus.github.io/Arcade/games/target-share/?view=compare) places two QBs alongside NFL rates under the same situation filters. The NFL baseline pools eligible plays across teams. Top-three and red zone target concentration use each QB’s share weighted by target count. Percentiles require 25 plays per QB and at least two qualifying values. A high percentile indicates a larger value, including for sacks.

The app works from a local snapshot. Its date is the latest game date included and the last week can be partial. To refresh from [nflverse](https://github.com/nflverse/nflverse-data) using [nfl_data_py](https://github.com/nflverse/nfl_data_py), run these commands at the repo root in a Python 3.11 virtual environment. Only the import needs Python.

```sh
python -m pip install -r tools/target-share/requirements.txt
python tools/target-share/import_season.py
npm run test:target-share
npm run build
```

The importer writes `games/target-share/season.json`. Each weekly record contains week, team, passer and receiver GSIS IDs, targets, receptions, receiving yards and passing touchdowns. The offense section stores individual plays indexed by team game and player ID. Its column layout is defined in `import_season.py` and decoded by `offense.js`. Rebuilding `sw.js` lets existing installations pick up the new data when the changes are published. Team logos and player photos come from ESPN. Additional headshots load online when filters change, with team logos as the offline fallback. Inter is distributed under the [SIL Open Font License](games/target-share/inter-license.txt).

## Ithaca

You’re Odysseus. You wake up on a beach after twenty years away, dressed as a beggar, with 108 men in your house courting your wife. The whole island is there to walk around: the beach, the pig farm, the road through the olives, your father’s orchard, the courtyard, the great hall, the weaving room and the harbor. The light changes as the story goes on, from first light on the beach to the night before the contest and the morning after.

| | Keyboard and mouse | Touch |
|---|---|---|
| Walk, run, jump | **W A S D**, **Shift**, **Space** | Left thumb (push to the edge to run), arrow button |
| Look | Mouse | Right thumb |
| Speak or use | **E** | Tap the label |
| Interact with a person | **G**, or **F** → Within reach | Tap the hand, then choose a person |
| Turn Free Play on or off | **M** → Free Play | Menu → Free Play |
| Things you can do here | **F** | Hand button |
| Take out the bow | **B** | Bow button |
| Shoot | Hold the mouse button to draw, let go to shoot. Right button eases the string | Hold the round button, slide to aim, let go |
| Change view, hint, undo | **V**, **H**, **U** | Menu |

**The Odyssey, or your own story.** The game follows Books XIII to XXIV of the poem: the swineherd’s hut, telling your son who you are, old Argos, the fight with the other beggar, Penelope by the fire, the contest, the bed that can’t be moved, and your father in his orchard. Every choice that follows Homer is marked with a lyre and **As in the Odyssey**, and picking those takes you through the whole poem. The other choices are yours to make, and people remember them: who you trusted, who you spared, whether Athena is still with you. If you leave the poem, the menu, the hint and the last page all offer **Back to Homer’s story**, which returns you to just before you left it. **Books of the poem** in the menu starts you at any part.

**Free Play** hides the goal and pauses automatic story scenes. You can switch it on or off mid-voyage. You can still choose story actions, start a fight or reach an ending. The same interactions are available in either mode.

**People and possessions.** Approach someone and open **Interact**. Even the men sharing a bench have separate memories and belongings. Under **Talk**, try a compliment, a private confession or an apology. Under **Items**, you can give, ask for or steal food and wine, or lend someone your sneakers. Under **Favors**, ask a friend to draw attention, follow you or wait. Companions return to their usual roles when the story jumps ahead or a battle starts. **Provoke** lets you insult or shove someone. An angry person may hit back.

**Watch who’s looking.** The interaction panel tells you who can see your hands. Under **Act**, call out to draw eyes to you, or face a spot and toss a pebble toward it. If someone catches you stealing, they can warn the owner. If you take the bow in front of someone, their shout can reach people who missed the theft. Open **People** to see who remembers what.

**The blue box** lies a little way down the beach from the Phaeacians’ treasure. Lift the lid and try on the sneakers, or pack them for later. Change shoes in **Inventory** (**I**). Walk or jump to see the soles light up. Witnesses remember the first flash they see, even if a companion is wearing the shoes.

**Athena** is fond of disguises. After speaking with the shepherd on the beach, look for Mentor on the Olive Road, in the palace courtyard or at Laertes’ farm as the story unfolds. Ask about his eyes, or visit the courtyard at night.

**The look and the music.** Ithaca is drawn like a role-playing game from around 2002: grainy pictures on every surface, plain light, a low cloudy sky, dark water and fog that hides whatever is far off. The music is two wooden flutes, tuned a hair apart, playing short tunes with long quiet between them.

**The bow** hangs on the far wall of the great hall. Once you have it you can shoot anybody: Penelope, Telemachus, Antinous, any of the other suitors, the herdsmen, the old nurse, even the dog. A full draw flies true, and a head or chest shot does the most. Everyone who sees it reacts. Shoot Penelope and Telemachus comes for you with a spear. Shoot anyone in the hall and the suitors rush you, until enough of them are down that the rest give up. How it ends depends on who is still alive.

You don’t have to shoot anyone. Whispers are private, but a public deed can turn the entire hall against you. A distraction gives you a few seconds unwatched. You can win the contest through the twelve axes, strike a bargain, take your family away or just sail off. **People** shows what each witness remembers and **Journal** keeps your recent turns. The game saves on this device.

Run `npm run test:ithaca` to play Homer’s story from end to end, try the other ways through it, walk from the beach to the bow and shoot everyone on the island. Add `-- walk`, `-- shots`, `-- war` or `-- poem` to run one part.

## Arrow Cube

Tap an arrow and it slides away head first, with its body following. The head always travels in a straight line on its own flat level of the shape. It carries on off the edge and across open gaps, so an arrow lying on that same level on another part of the shape can be in the way. The shape itself blocks it too: an arrow aimed into a concave corner, where a wall rises up in front of it, can't get out that way. If anything is in the way, the arrow bumps back and you lose one of your three stars.

**Press and hold an arrow to see where it would go**, without moving it. A dotted trail runs from its head along the way it would take, still faintly visible where it passes behind the shape. If the way is clear the trail is green and runs off the shape; if not, it stops in red where it would hit, and the arrow in the way lights up red. Slide your finger to check other arrows; letting go does nothing, so it never costs a star.

Shapes are built from cubes. You'll see plain boxes and flat slabs, plus cubes with bumps, stairs, towers, arches, crosses, rings, L and U shapes, pyramids, T shapes and stacks. Arrows only go where you can comfortably see and tap them. The walls deep inside a narrow gap (say between two tall towers) are left empty, because you could only ever see them edge-on.

The giant puzzles (Mega, Giga, Huge and Mega Huge) have simple, chunky shapes made of a few big blocks: a box, an L, a T, a plus sign, big steps, a stepped pyramid, a block with a corner cut out, a thick arch, stacked blocks, and a block with a smaller one on top. Every side is a big flat face, with no deep gaps and hardly anywhere two separate parts sit on the same level, so even zoomed right in you can tell what could be in an arrow's way. Huge and Mega Huge go through every shape before any comes round again. What makes them hard is the arrows: they're long (about 12 cells on average), they wind round the edges, two-way arrows are rarer, and only about 3 in 100 can move at the start.

**Seeing the shape.** Sides facing the light are brighter, inside corners are shaded and the outside edges are outlined, so you can tell the sides apart. The little cube in the top corner turns with the shape and is labelled Front, Back, Left, Right, Top and Bottom. Tap one of its sides to look straight at that side of the shape (the side you're facing lights up): it turns the shortest way, keeping the shape as near the way up it already was as it can. Its arrows turn the shape a quarter turn that way, so tapping one again and again takes you all the way round. Zoomed in, you stay looking at the same spot.

| Piece | What it does |
|---|---|
| Black arrow | Slides out the way it points. |
| Blue marker | Steers any arrow that slides over it. |
| Purple marker | Steers like blue, then flips around 180°. |
| Green/yellow arrow | Has a head on each end. It leaves from the end you tap nearer. |
| Orange (forked) arrow | Has two heads. Both leave at once and the arrow splits, so both ways out must be clear. |
| Yellow edge | Arrows slide around it onto the next side instead of flying off. |

**Modes** (pick from the Arcade menu or the ⚙ menu; each keeps its own progress):
- **Levels**: the main run. New pieces arrive gradually: blue at level 4, two-way at 6, yellow edges at 8, purple at 12, forks at 14. Every 5th level is HARD (red), every 10th SUPER HARD (dark and gold), every 50th MEGA HARD (orange and pink) and every 100th GIGA HARD (black and neon, with around 400 long arrows).
- **Hard**: endless hard puzzles with every piece.
- **Super Hard**: endless super hard puzzles, big and dense.
- **Huge**: enormous shapes made for chipping away at over many sittings. The first has about 1,100 long arrows, and they grow to about 2,500. Every move is saved along with where you were looking, and there are no stars to lose. A new one takes a few seconds to build. After that it's kept on your phone, and the next one is built in the background while you finish the current one. Hint lights up an arrow that can leave, nearest to where you're looking, and turns and zooms the view to it if it's out of sight.
- **Mega Huge**: like Huge, only several times bigger. The first has about 4,500 long arrows, and they grow to about 7,000. A new one can take up to half a minute to build (the next is built in the background while you finish the one before).

Levels are generated on the fly, so they never run out, and the same number always gives the same puzzle. You can jump to any number from the ⚙ menu.

**Every level is solvable.** Levels are built backwards from an empty shape, so a solution always exists. Then arrows that touch are joined into long ones that wind round onto other sides, and arrows that could leave straight away are worked into their neighbours, so only a few can move at the start. Each of those changes is kept only if the level can still be finished. Finally each level is searched for any order of taps that could leave you stuck, and rejected if one is found. `node tools/test-levels.mjs 1 150 levels` re-checks levels 1–150 (use `hard`, `super`, `huge` or `megahuge` for the other modes) and also plays each one 25 times in random order. Puzzles without purple markers can't have dead ends at all (clearing an arrow only ever opens things up), so for the giant ones the check is simply that they can be finished.

## Hexit

Tap a hexagon and it slides off the honeycomb the way its arrow points, straight across any gaps. If another tile (or a stone) is in the way, it bumps back and you lose one of your three hearts. Clear every tile to win: your stars are the hearts you have left. **Press and hold a tile to see where it would go** without moving it: the trail is green if it gets away, and stops in red at whatever is in the way.

Tiles are coloured by the way they point, so you can see at a glance which ones run the same way.

| Piece | What it does |
|---|---|
| Two-way tile | Has an arrow at each end (and is half in each colour). It leaves from the end you tap nearer. |
| Stack | Leaves one tile at a time; the badge says how many are left. Each tile underneath has its own arrow, and the stack blocks the way until it's all gone. |
| Frozen tile | Can't move until a tile right next to it flies away. |
| Stone | Never moves, and nothing gets past it. |
| Blue pad | Turns anything that slides over it the way the pad points. |

**Modes** (pick from the Arcade menu or the ⚙ menu; each keeps its own progress):
- **Levels**: the main run. New pieces arrive gradually: two-way tiles at level 4, stacks at 7, frozen tiles at 11, stones at 16, pads at 21 and taller stacks at 26. Every 5th level is HARD (red) and every 10th SUPER HARD (dark and gold).
- **Hard** and **Super Hard**: endless big boards with every kind of piece.
- **Huge**: boards of 700 tiles and more, for chipping away at. There are no hearts to lose, and your place is saved as you go, along with where you were looking.

Drag to move around a big board, pinch (or scroll) to zoom, and **Fit** shows the whole thing. Hint lights up a tile that can leave, turning the view to it if it's out of sight, and Undo puts the last tile back.

**You can never get stuck.** Boards are built backwards from empty: each tile is put down pointing a way that's clear of every tile already there, so played forwards there is always a tile that can leave, whatever order you go in. (Taking a tile away only ever opens things up.) Each tile prefers to point across cells that are still to be filled, so the tiles put down after it end up in its way: only about one tile in seven can move at the start of a level, and fewer still on the Hard, Super Hard and Huge boards. `node tools/test-hexit.mjs 1 60` rebuilds boards in every mode and clears each one in several random orders.

## Gem Swap

Swap two neighbouring gems to make a line of three or more of the same colour. Each level has goals at the top (collect so many of a colour, break the crates, crack the ice, free the chained gems or bring the coins down) and a number of moves to do it in.

You play your way through the castle, ten levels to a chapter, each with its own painted scene behind the board: the Palace Garden, the Great Hall, the Moonlit Courtyard, the Crystal Cavern, the Royal Harbour and the Snowy Keep (then round again). The level card shows how far through the chapter you are.

Bigger matches leave a power-up behind:

| Match | Power-up | What it does |
|---|---|---|
| 4 in a row | Rocket | Blasts a whole row or column, the way it points. |
| L or T shape | Bomb | Clears everything around it. |
| 2×2 square | Butterfly | Clears the gems around it, then flies off to hit something a goal still needs. |
| 5 in a row | Prism | Swap it with a gem to clear every gem of that colour. |

Power-ups look nothing like gems: each sits in a glow with rays of light turning behind it, and they twinkle. They have no colour of their own, so they never join a line. Swap one with any gem to set it off, or tap it to set it off where it is (that's a move too). Swap two power-ups together for a combo: two rockets clear a row and a column, a rocket and a bomb clear three of each, two bombs make one enormous blast, a butterfly carries the other power-up off to its target, a prism turns every gem of a colour into the other power-up, and two prisms clear the whole board.

- **In the way:** crates break when you make a match next to them or blast them, and the tougher ones take two or three hits. Some crates are treasure chests: break one open and the power-up inside is yours. Chained gems can't be moved, but they can be matched. Ice breaks when the gem sitting on it is cleared (thick ice takes two goes). Coins have to be brought down and out through the bottom of the board.
- **Levels** bring in one new thing at a time, with a card explaining it. Some start with power-ups already lying on the board. Every 5th level from 10 is HARD (crimson) and every 20th SUPER HARD (midnight); the level after a hard one is a TREASURE level (gold): four colours, chests to crack open, power-ups to start you off and moves to spare. Finish with moves to spare for more stars; each level's card says how many you need for three. Any moves left over at the end go off as rockets.
- **Help:** each level gives you one Hammer (smash any square), one Rocket (clears a row) and one Shuffle, and none of them costs a move. Hint points out a good move, and the game shows you one by itself if you stop for a few seconds. Run out of moves and you can take 5 more to finish the level, for one star.
- **Win streak:** win levels in a row and the next one starts with power-ups already on the board: a rocket after one win, a bomb as well after two, and a prism too after three or more. Taking extra moves, or giving up on a level part way through, ends the streak.
- Levels are made from their number, so the same number is always the same level. The gems are dealt differently each time you try, and a level in progress is saved move by move.

**Every level is tried out before you play it.** A practice player has a dozen goes at each level. A level it finishes in a handful of moves is given more to do, and one that swings between quick and endless (so it would come down to luck) is thrown away for another. Then the number of moves is set so that it wins nearly every time on a normal level, about half the time on a hard one and less on a super hard one. `node tools/test-gem-swap.mjs 1 60` rebuilds levels 1–60, plays random moves on each to check the board always settles properly (nothing left floating, nothing left matched), checks that a saved game replays exactly, and lets the practice player have a go at each.

## Water Sort

Tap a tube to pick it up, then tap another to pour. The colour on top pours across, as much as fits, but only onto the same colour or into an empty tube. Fill every tube with a single colour to win.

- **Endless levels.** They start with 3 colours and grow to 12. Later levels are chosen from several random deals, keeping the one with the most dead ends to fall into, so they keep getting trickier.
- **Hard levels** come every 10th level, with two extra colours (up to 14) and the trickiest deal out of ten.
- **Mystery levels** hide every colour except the top one until you uncover it.
- **Help:** Undo as much as you like. Hint shows a pour that leads to a finish, and each level gives you one extra empty tube. If you pour yourself into a corner the game tells you, so you're never stuck without knowing.

Every level is solved by the computer before you see it. `node tools/test-water-sort.mjs 1 500` re-checks levels 1–500.

## Loop Shot

A picture made of coloured blocks sits inside a loop of track, and cannons wait in columns below it. Tap a cannon at the front of a column and it rides once round the picture: along the bottom, up the right side, back along the top and down the left. At every row and column it passes it looks straight in, and if the first block it sees is its own colour, it shoots it. One shot per row or column, so blocks behind other blocks have to wait until the ones in front are gone.

The number on a cannon is how many shots it has, and between them the cannons have exactly one shot for every block. A cannon that uses its last shot is done. One that gets all the way round with shots left over waits in a spot below the track until you tap it again. The waiting ones stand in a line: a new one joins from the right, and when one leaves, those behind it move up. If a cannon comes back and every spot is taken, you're out of room. That's the only way to lose: with the spots full you can still send a cannon, as long as you send a waiting one after it in time to free a spot, and so juggle them. Clear every block to win. Up to five cannons can be on the loop at once. While none of them has anything to shoot, time hurries along, except when every spot is taken.

**It takes some thought.** The cannon you need is often behind one that can't do much yet, and each of those you send out of the way holds a spot until its colour turns up. Look at which colours are showing and what's hiding behind them, look down the columns for what you'll need next (tap the **+4** under a column to see all that are still in line), and don't send a cannon just because a block or two of its colour is in sight.

- **129 pictures, 248 levels.** Animals, food, places and things, about 30 blocks across after the first dozen. Most have a shape of their own, standing on the bare floor with a few loose stars, leaves or hearts about them, and shaded so they look round. The rest fill the frame, with a sky or a backdrop that fades from one colour to the next. The outside of a picture is never just a band of one colour round it. The second time round the pictures are the other way about, with new cannons in a new order, which makes a different puzzle. After level 248 they go round again from level 11.
- **The first nine levels** are there to learn on. After that every 5th level is hard, every 10th very hard, and the one after that a breather.
- **Short of room:** most levels have five waiting spots, but some have only four, or three.
- **Mystery cannons** (from level 8) keep their colour and their shots to themselves until they reach the front.
- **Linked cannons** (from level 14), joined by a bar, set off together. Each wears a tag in the other one's colour, even when that one is too far back to see. Both have to be at the front, and the loop needs room for two.
- **Locks and keys** (from level 22): a padlocked cannon can't set off, and holds up the ones behind it, until you shoot the block with the key on it.
- **Stars.** Three for a level cleared with no help. One goes if you use Undo, and one if you use Hint or the spare spot.
- **Help, for each go at a level:** three Undos (each takes back your last tap and puts everything back as it was at that moment), three Hints (each points at a cannon that leads to a finish, or tells you there's no way by sending them one at a time), and one spare waiting spot, which can also rescue you when you've just run out of room. Restarting gives you all of it back.

**Every level can be done, and not by luck.** The levels are built ahead of time (by `tools/loop-shot/make-levels.mjs`) and come with the game. Each starts as a picture with its cannons dealt out at random. Then four pretend players try it over and over, while the builder swaps cannons about and keeps whatever beats them, always making sure a way through is left. One player taps anything. One goes by eye, sending the colour it can see most of. One works out exactly what every cannon would do on its next lap, and takes the best. One plays in a hurry with several cannons out at once. None of them plans ahead, and that's the point: planning ahead is what the level asks for. From level 10 on, the one tapping anything wins about 1 game in 45, the ones going by eye or by counting about 1 in 25, and the one in a hurry about 1 in 12. A level also has to be fair: someone who does think ahead, keeping a limited number of lines of play in mind, must be able to find a way. `node tools/test-loop-shot.mjs` plays every level's answer through on the real rules, tries the pretend players again with fresh dice, and prints how they did.

To change the pictures, edit `tools/loop-shot/scenes.mjs` and run `draw.mjs`, then `make-levels.mjs` (it only rebuilds the levels whose picture has changed). The pictures are boiled down to blocks from two sets of free emoji artwork: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft (MIT licence) and [Noto Emoji](https://github.com/googlefonts/noto-emoji) by Google (Apache 2.0 licence); see `tools/loop-shot/CREDITS.md`.

## Car Park

Slide the cars and trucks out of the way and drive the red car out through the gap on the right. Drag a vehicle to drive it: it only goes forwards or backwards along its length, never round a corner. One move is one vehicle driven any distance, and driving the same one again straight away still counts as the same move.

- **Stars:** the fewest moves each puzzle can be done in is shown at the top (MIN). Match it for 3 stars; a few more than that gets 2.
- **Help:** Undo as much as you like, and Restart puts everything back for a fresh go. Hint works out the best next move from wherever you are, counting moves the way the game does (carrying on with the car you just moved is still the same move), and shows it; tap Hint again and it makes that move for you.
- **Four modes**, each an endless numbered run with your stars for every puzzle: **Easy** (5 to 9 moves), **Medium** (10 to 17), **Hard** (18 to 28) and **Expert** (29 or more, sometimes with a concrete bollard in the way). Later numbers in each mode creep towards the hard end. The next puzzle is worked out in the background while you play, and the ones in play are kept on the phone.

**The fewest moves are worked out exactly.** Puzzles are built backwards: the computer lays out a car park with the red car already at the exit, finds every arrangement the vehicles can reach from there, and measures how far each one is from the nearest way out. The farthest one becomes the puzzle, so its minimum is exact, never a guess. Hard and Expert car parks take a long time to find from scratch, so the first 200 of each come from a bank found ahead of time by the same search (`games/car-park/js/seeds.js`, remade with `node tools/test-car-park.mjs --seeds`): one car park per puzzle, easiest first. After that they're built from scratch while you play the one before. No two puzzles are ever the same car park. `node tools/test-car-park.mjs 30` re-checks 30 puzzles of each mode with a separate search, plays each answer out, checks that no puzzle repeats another, and that following the hints after a part-way move still finishes in the fewest moves.

## Crossword

Read the clue, type the answer. Every square belongs to a word across and a word down, so each answer helps with the ones that cross it. Tap a square to go there, tap it again (or tap the clue) to switch between across and down, and use the arrows beside the clue to go through them all. **Clues** opens the whole list; on a tablet held sideways or a computer, the lists sit beside the grid.

- **Four sizes**, each with your time for every puzzle: **Mini** (5×5, 100 puzzles), **Quick** (9×9, 40), **Classic** (15×15, 17) and **Giant** (21×21, 25, around 150 clues each). Each Classic and Giant has a title and a theme that ties its long answers together (the Giants' are puns); the card at the end explains it. You can jump to any number from the ⚙ menu, and each puzzle you've started keeps your place.
- **Help:** Check crosses out the letters that aren't right. Hint fills in the square you're on (or the next one in the word that needs it) and leaves a gold corner. **Show mistakes as you type** in ⚙ turns wrong letters red straight away.
- **Giant on a small screen** opens zoomed in, and the view follows the word you're on. Drag the grid to look around, or tap **All** to see the whole thing and **Zoom** to go back in.
- **The clues like a joke.** A question mark at the end means wordplay, but plenty of the others are up to something too.
- **Answers hardly ever come back.** Five letters or more: once in the whole game. Four letters: once in any one size, apart from 65 that two Giants share. Three letters: twice in any one size, or three times in the Giants. No clue is ever used twice.
- **On a computer** just type. The arrow keys move and turn, Space turns, Tab and Enter go to the next clue (with Shift, the one before), **?** gives a hint and Ctrl+Z undoes. (H and U are letters here, so they don't do what they do in the other games.)

The grids are laid out and filled by computer from a list of everyday words, and the clues are written for this arcade. To change a clue, edit its line in `tools/crossword/clues.txt` (a word that comes up more than once can have several, separated by `|`, used in turn) and run `node tools/crossword/build.mjs`. `make-grids.mjs` in the same folder makes more grids for `grids.txt` (Minis from the words that already have clues; for the bigger ones, give it a word list); a Classic can take it a few minutes. The Giants, and the second set of the other sizes, came from a quicker one-off version of it; the last 15 Giants were then reworked together, a few squares at a time, to swap out the answers they had in common. It leaves out words the finished grids have used up. `redone.txt` lists the puzzles that were swapped for new ones after the first release, so that saved games don't count them as solved. `node tools/test-crossword.mjs` checks that every grid is fair and symmetrical, that answers don't come back more often than that, that no clue is used twice or gives away its answer, and that typing the answers in gets to the end.

## Sudoku

Fill the grid so every row, column and 3×3 box has 1 to 9 exactly once. Tap a square, then a number. Notes pencil in possibilities, wrong numbers turn red (this can be switched off in ⚙), and notes clear themselves as you place numbers. On a computer you can type numbers, use the arrow keys, and press **N** for notes.

Four difficulties, each an endless numbered run with its own best time:
- **Easy**: solvable using only the two basic moves: a square where just one number fits, or a number with just one place to go.
- **Medium**: also needs locked candidates (a number stuck in one row or column of a box).
- **Hard**: needs pairs or triples.
- **Expert**: needs X-Wings, Swordfish or XY-Wings.

Every puzzle has exactly one solution and can be solved by logic alone, with no guessing. Hint fills in the next square you could work out and says why. `node tools/test-sudoku.mjs 60` re-checks 60 puzzles of each difficulty.

## Nonogram

Fill in squares so each row and column matches its clue, and a picture appears. The numbers are the runs of filled squares in that line, in order, with at least one gap between them: "3 1" means three in a row, then a gap, then one more.

- **Controls:** tap a square to fill it, or drag along a row or column to fill a run in one go (a bubble counts the squares as you go). Long-press, or switch **Fill** to **Cross**, to cross out squares you know are empty. Tapping a marked square clears it. On a computer, right-click (or right-drag) crosses out, the scroll wheel zooms, and **F** switches between Fill and Cross.
- **Help as you go:** the row and column under your finger light up, clue numbers turn grey once their run is done, and finished lines cross off their leftover squares (that can be switched off in ⚙). Wrong squares show up straight away and count as mistakes; switch that off and a clue turns red instead when its line can't be right as marked. Hint fills in (or crosses out) the next square you can work out and says why, like "Row 4: the 6 has to cover this square, wherever it goes." Undo takes back a whole drag at once.
- **Sizes:** Easy 10×10 (mostly little hand-drawn pictures), Medium 15×15, Hard 20×20 and Huge 25×25, each an endless numbered run with a best time. Pinch to zoom on the bigger grids. Huge starts zoomed in at the top left, the clues stay stuck to the edges as you move around, and the corner shows a little map of the picture so far. Each size keeps the last few puzzles you've started, so you can go back to one later.
- Finish one and the picture colours itself in: critters, badges, landscapes, islands, quilts and more.

**Every puzzle has exactly one answer and can be solved line by line, with no guessing.** Each one starts as a picture, which is then solved by a solver that only ever looks at one line at a time, the way a person does. If it gets stuck, a square in the part it couldn't work out is changed and it tries again. `node tools/test-nonogram.mjs 30` re-checks 30 puzzles of each size, counts the answers a second, separate way on the smaller ones, and walks the hints all the way through some of them.

## Minesweeper

Dig out every square that isn't a mine. Each number says how many of the 8 squares around it hide one. The game opens a starting patch for you, and **every board can be cleared from there by logic alone**, so there's never a 50/50 guess. Boards are made by a solver that only uses deductions a person can make; when it gets stuck, it moves a mine out of the way and tries again.

- **Controls:** tap to dig; long-press (or turn Flag on) to flag. Tapping a number whose mines are all flagged digs the rest around it. Drag to move and pinch to zoom; **Fit** switches between the whole board and a close-up. On a computer, right-click flags and the scroll wheel zooms.
- **Forgiving:** hit a mine and you can undo that tap. Hint digs a square the numbers prove is safe, and points out any wrong flag first.
- **Sizes:** Easy 9×9 (10 mines), Medium 12×16 (32), Hard 16×30 (90) and Huge 30×50 (300) for chipping away at. Each has an endless numbered run and a best time.

`node tools/test-minesweeper.mjs 100` re-checks 100 boards of each size.

## Star Swarm

A shooter in the style of the 1981 arcade classic, played on a 224 × 288 screen like the machine's, with its own pixel art, sounds and name. Slide your thumb on the left pad to move, and tap **FIRE** (or the screen itself) to shoot; only two shots can be in the air at once, so aim. On a computer: arrow keys (or A and D) and Space, and P to pause.

Attackers swing out to one side and back across as they come down, and fire on the way, not as they set off. Their shots fall about twice as fast as they do and can only lean a little towards you, so a shot is well clear before whoever fired it arrives: dodge the shot, then slip back under and shoot. Nobody shoots on stage 1; after that more and more of the attackers carry a shot. (These speeds and timings were measured from a home-console version of the arcade game and matched to it.)

Each stage, forty enemies fly in in five waves and line up: four bosses on top, two rows of butterflies, two rows of bees. Then they peel off and dive at you, shooting. Clear them all to go on to the next stage; they get faster, more of them dive at once, and they fire more.

| | In line | Diving |
|---|---|---|
| Bee | 50 | 100 |
| Butterfly | 80 | 160 |
| Boss (takes two hits) | 150 | 400 alone, 800 after shooting one of its escorts, 1,600 after both |
| A bee's three transformations (stage 4 on) | | 160 each, and 1,000, 2,000 or 3,000 for all three |

- **Tractor beam:** a boss can stop above you and send down a beam. Get caught and that fighter is captured: it sits above the boss, in red. Shoot that boss *while it dives* and the fighter comes back to fly beside your next one, a dual fighter with twice the shots (and twice the width). Shoot the boss in the line-up instead and the fighter turns on you (1,000 if you shoot it; shooting your own captured fighter above its boss scores 500 and loses it).
- **Challenging Stages** are stage 3 and every fourth stage after (7, 11, 15, …): forty enemies fly past in five groups, nothing shoots and nothing can hurt you. Each hit is 100, each whole group 1,000 to 3,000, and at the end you get 100 a hit, or a special bonus of 10,000 for all forty.
- **Fighters:** you start with three. A new one comes at 20,000, at 70,000, and every 70,000 after that. When only a few enemies are left they stop going home and attack without a rest.
- The flags at the bottom right count the stages, and at the end you get your shots fired, hits and hit-miss ratio. The high score starts at 20,000, as the machine's did.
- **Coming back:** leave part way through and you can carry on from the start of the stage you had reached. In ⚙ you can make Fire keep firing while it's held (the arcade made you tap).

**The rules are checked against the arcade's.** `node tools/test-star-swarm.mjs` checks that every stage brings in the right forty in the right places, the points for everything, the two-hit bosses, the Challenging Stage bonuses, capture and rescue, and when extra fighters come; then a simple robot player plays a dozen whole games, twice each, to check that nothing ever jams and that the same game always plays out the same way.

## Snake

The classic: the snake never stops, you steer it, and every apple makes it one longer. Swipe anywhere to turn (one long drag can make several turns); on a computer use the arrow keys or W A S D, and Space or P to pause.

- **Apples** score 10 and the snake speeds up a little as it grows.
- **Gold stars** turn up every fifth apple and only stay a short while: up to 50 points, more the sooner you reach one, and they don't make you longer.
- **Edges:** with Walls, running into the edge ends the game; with No walls you come back in on the other side.
- **Speed:** Slow, Normal or Fast. Each mix of edges and speed keeps its own best score.
- Running into yourself ends the game, but following your own tail round is safe: it moves out of the way first.

`node tools/test-snake.mjs` checks the rules one by one (turning, growing, walls and wrapping, stars and scoring), then a simple robot plays thirty whole games, checking after every step that the snake is still in one piece and that the same game always plays out the same way.

## Honey Run

An endless runner in 3D. A bear cub has made off with a pot of honey and is dashing across the American West, down a three-lane railway, with the beekeeper and his bees after it. Swipe left or right to change lane, up to jump and down to roll (in the air, down drops you fast). On a computer: the arrow keys or W A S D, Space to jump, P to pause, B to get on a honeyboard.

- **In the way:** jump the fences and hay carts, roll under the striped barriers, and go round the wagons, or run up a ramp and along their roofs, where the best coins are. Some trains roll towards you: their lamps are lit.
- **The beekeeper:** run into something head-on and the run is over. Swipe sideways into a wagon and you only stumble, but he and his bees catch up, and a second stumble while they're near ends the run.
- **Coins show the way:** an arch of them over a fence (the shape of the jump that clears it), a low line under a barrier, a hop up onto a hay cart and off the end, and a line up a ramp, along the roofs and down off the end. A plain row of coins never runs into anything.
- **Power-ups:** a magnet pulls in coins from every lane, balloons float you over everything along a trail of coins, boots make a jump high enough to land on the roofs and catch every coin above or below you in your lane, double doubles the score, and a bubble shrugs off one crash.
- **Honeyboards:** tap twice (or tap the button in the corner, or press B) to ride one. For thirty seconds a crash breaks the board instead of ending the run. You can ride two in a run. You start with three, and can find or buy more.
- **H-O-N-E-Y:** the five letters turn up along the line, one at a time, and are kept from run to run. Spelling the word wins 250 coins and a mystery hive.
- **Mystery hives** are also found on the line now and then. They're opened when the run is over: coins, honeyboards, or once in a while a jackpot.
- **Coins** buy longer-lasting power-ups and new cubs in the shop, and after a crash you can pay to carry on from where you were, at most twice in a run. It always costs half as much again as the whole run has brought in (at least 1,000), and three times that the second time, so a run can't pay to keep itself going. Upgrading the magnet also makes each coin it pulls in worth more: double from level 2, triple from level 4. There are seven cubs, each with an outfit of its own.
- **Goals:** there are always three in hand, and the pause card shows how you're getting on. Finish all three and your score multiplier goes up by one for good, straight away, with three new goals to start on in the same run.
- **Across the West:** the line runs through eight places, one after another, and says where you are as you arrive: the coastal redwoods, Yosemite (granite walls and waterfalls), the snowy Rockies, Monument Valley, the Grand Canyon at sunset, Las Vegas at night, Yellowstone in autumn (geysers, hot springs and bison) and the Pacific coast (beaches and a big red bridge), then round again, getting faster and busier as it goes. Your first run sets off from Yosemite, with the Rockies next; after that each run starts somewhere different. The order and the lengths are in `js/route.js`.
- **Skiing:** in the Rockies the line sometimes disappears over the edge of a mountain, and the cub skis down it: 880 metres of piste, dropping some 350, and a good deal faster than running. It starts among bare crags at the summit with the whole valley spread out below, goes over the lip, sweeps left and right down steep pitches and easier ones into the forest, and levels out in the village, where a crowd is waiting at the finish. On the steep the cub drops into a racer's crouch, and stands up out of it to turn. Go round the fir trees, jump the logs and drifts, and tuck under the banners. Ski between the flags of a gate for points: each one in a row is worth more, up to ten. Hit a jump and the cub flies high over the trees. In the air, press up for a flip, down for a grab, or left or right for a spin, as many as you can fit in. Two or three in one flight score far more than one, but only if the last is finished before you land. Tricks and gates give points, never coins. The beekeeper follows on a sledge.
- **Scale:** a wagon stands about twice as tall as the cub and a lane is about twice as wide as the cub is tall. On a phone the camera sits close behind, so the lane you are in nearly fills the screen and the lanes beside it run off the edges; it glides across after the cub when you change lane.
- **A busy line:** the lanes beside you are often a wall of wagons, two to six long, so much of the run is down corridors between trains, with plenty of ramps up onto the roofs, and trains start rolling towards you early on. Signals stand close beside the line and a stone road bridge crosses it every so often, high enough to float under on balloons.
- **Beside the line:** it comes in stretches of 80 metres: a town, open country, a cutting between walls of rock, a station with people waiting on the platforms, a bridge over a river, or a tunnel. Each place has its own: saloons and false fronts in the desert, log cabins in the parks, casinos in Las Vegas, painted houses by the sea, tree trunks and rock arches to run through. The things themselves are in `js/props.js`. Everything close to the line streams past at the edges of the screen, so the run feels fast.
- **The look:** everything is painted in code when the game opens, with no picture files: bricks, planks, ballast, shop fronts, posters and the graffiti on the wagons (`js/textures.js`). Things cast real shadows, shiny ones reflect the sky, and clouds stand over the horizon. Each place has its own light, its own skyline (forest, granite domes, snowy peaks, mesas, a city or the bay) and its own things in the air, such as drifting leaves, dust or snow. Lamps, windows and train headlights glow at night. The cub has a soft shadow right under it that shows where it will land.
- **The feel:** the cub is a jointed puppet: it sprints, leaps, spins, somersaults, tucks into a roll, surfs the board and dangles from the balloons, passing smoothly from one to the next. A lane change is quick off the mark and eases into the new lane, with a lean of the cub and a tip of the camera. The camera keeps to the height of what the cub last stood on, so a jump is seen to rise, and only climbs when it lands on a roof.
- **Music:** a bouncy tune is played by the game itself, picking up speed with the run. It has its own switch on the pause card.
- **Kept light for phones:** the cub is drawn part-way between the rules' steps, so the line glides by evenly whatever the screen's refresh rate. The trackside is built on another thread, so laying it never holds up a frame. Wagons a long way off are drawn plainer and every wagon's shadow is a box's; the nearest things are drawn first so hidden ground costs nothing. If the phone still can't keep up, the picture is drawn a notch less sharp until it runs smoothly, and as a last resort does without the cast shadows. It needs a browser with WebGL 2.

**There is always a way through.** The line is laid a beat at a time, and one lane is always passable on foot: clear, or with a fence to jump, a barrier to roll under or a cart to hop. A train never starts in a lane with no way out to the side. `node tools/test-honey-run.mjs` checks the rules one by one, then a practice player that keeps to that promised lane runs forty different lines for six kilometres each without being stopped, skiing included. It checks that the mountain is downhill all the way and that nothing is hidden behind a brow until too late. It also builds the scenery for all eight places and checks that nothing hangs over the line and that no stretch is too heavy to draw.

## Prism Break

A brick breaker. Slide your finger to move the paddle and lift it to launch the ball; break every brick to clear the level. On a computer the paddle follows the mouse (or the arrow keys), and a click or Space launches.

- **Aiming:** where the ball lands on the paddle decides where it goes: the middle sends it straight up, the ends out to the side. A served ball leans in towards the middle of the field, and dots show the way it will go.
- **Bricks:** plain ones break in one hit, tough ones (silver frame) in two, armoured ones (gold studs) in three. Steel never breaks, and doesn't have to. A bomb takes its neighbours with it. A gift always drops a power-up. A hidden brick can't be seen until it's hit.
- **Power-ups** fall as capsules to catch: multi-ball, a wide paddle, a laser, fireballs that burn straight through, slow, a shield along the bottom that saves one ball, and an extra life. Two are worth dodging: shrink and fast.
- **Combos:** each brick broken before the ball touches the paddle again is worth more than the last.
- **Levels:** fifty laid out by hand in five worlds of ten (Daybreak, Ironworks, Treasure Cove, Labyrinth, Supernova), each bringing something new; after that, Deep Space goes on for ever. Three lives a level; three stars for losing none.
- If only a few bricks are left and the ball keeps missing them, the paddle quietly helps by leaning the next bounce towards one.

`node tools/test-prism-break.mjs` checks every level's map, the bounces, each kind of brick and power-up, and then a practice player clears all fifty levels and twenty more, which proves no brick is out of reach and no ball can get stuck for ever.

## New in Town

A whole life in a small seaside town. You step off the train at Starling Bay at 18 with one suitcase, $1,500 and a bunk in the hostel, and live it a season at a time until the end.

- **Seasons and time:** each season gives you a few blocks of time. Tap a place on the map and spend them: work a shift, study, train, see people. Tap **Next** when you're done (on a computer, **N**); time left over counts as rest. Four seasons make a year, and the town changes with them. A bicycle or a car gives you more time every season. At the start of a season, **Same again** on the map plays last season's routine for you until a card comes up (anything played by hand comes out middling, and buying, selling and moving are never repeated).
- **Four skills** open the doors: Smarts, Fitness, Charm and Craft. They grow by doing things, more slowly the higher they get, and faster when you're happy.
- **Work:** now and then somebody you work with becomes a friend, and a drink after a shift keeps you in with them. There are thirteen careers, each a ladder of five or six jobs: kitchens, retail, building, tech, medicine, police, law, music, sport, teaching, the sea, banking and politics. A step up needs skills and shifts worked. There are three ways to do a shift: steadily, going the extra mile (counts for more and the boss notices, but it's tiring), or coasting (easy, counts for less, and the boss notices that too). Stand well with the boss and you can ask for a pay rise and may get a bonus; stand badly enough and you're out. **Me** shows what the next step still needs.
- **Work by hand:** every career has a game of its own, and any shift can be played instead of left to look after itself. A chef taps four pans as each comes ready; a shop assistant counts out change; a builder turns pipes until the water runs through; a programmer clears a board of bugs; a doctor follows a line with a steady finger; a constable picks a face from a witness's description; a lawyer finds the clause that has been changed; a musician plays notes as they reach the line; an athlete sprints, left foot and right; a teacher marks sums; a skipper steers between rocks; a trader buys low and sells high; a politician shakes hands and avoids tomatoes; and Sal's crew feel for the numbers on a safe. Each lasts under a minute and gets harder as you rise, and the skill the career runs on makes its game kinder. Played well, a shift pays up to half as much again and counts for more towards promotion; played badly, it pays and counts for less. After five shifts left to themselves the boss wants to watch, and the next has to be played. Backing out before a game begins costs nothing; giving one up part-way is asked twice and scores only a share of what had been earned.
- **College:** seventeen courses. A qualification lets you start a career partway up: a medical degree makes you a junior doctor, not a porter, and stands in for the nursing diploma and first aid below it. Each course is a run of classes and then an exam; revising lifts your mark, and a merit or distinction earns you more pay for good. Pay class by class, or put it on a student loan that a tenth of your wages then pays off.
- **A business of your own:** start a food stall, market stall, odd-job van, freelance desk, day boat or market pitch. Work in it to bring in money and build its name; with a good name, the skill and the money it grows, three times, into something like a restaurant group. From the second size it earns a little without you, and with a manager, most of what it would with you.
- **Health and mood:** health falls with age, overwork and illness, and when it runs out the life is over. Mood follows how life is going: a better home, friends, love, children, a pet. A good afternoon lifts you less the happier you already are, so it is how life is going, not a run of treats, that keeps a mood up. How you eat (cheaply, plainly or well) shows in your bills, your health and your mood. Being miserable slows everything down.
- **Homes and property:** seven homes, from the hostel bunk to Starling Manor, to rent or to buy with a loan. Buy a better home and the old one stays yours: let it out for rent, sell it, move back in, or trade it in when you buy. There are also places that can only be let (a lock-up, a shop, a guesthouse, an arcade). A home you own and live in can be improved, by builders or with your own hands if you have the Craft: a garden, a kitchen, solar panels, an extra bedroom.
- **The bank:** savings earn interest. There are shares in five local companies and an index fund that holds a little of each. Prices jump about from season to season and climb over the years, but each company's price wanders about what it is really worth and is pulled back towards it, so no lucky run goes on for ever; the miner strikes it rich or runs dry now and then, and a company that sinks far enough goes bust and takes your shares with it. Some pay a dividend every season, and now and then a company makes the news, for better or worse. A company you hold may be bid for (take the money, or hold out for more), and a friend in banking may whisper what Friday's news will be, which is a crime to act on. You can borrow, and insure your health and your home. Owe the bank more than it will stand and it starts selling your things.
- **People:** everyone in town is a man or a woman, with a job and two things they love doing; find those out and time together counts for more. Make friends at the pub, the park or hack night, and keep in touch or they drift away (or let a friendship go yourself). A close friend in the right job does you favours: a doctor gets you money off at the hospital, a banker a better rate on your savings, and so on through all thirteen careers.
- **Family:** you may arrive with a brother or sister back home (an heir's are the other children of the life before). They can be telephoned and seen like anyone else, they marry, turn up on your doorstep with a holdall, share what your parents leave, and do you the same favours as a close friend in their line of work. Grandchildren are people too: take them out for the day, once a season, and watch them grow up.
- **Love:** you say at the start whether you fall for men, women or both. Chat someone up at the pub, try the dating app, or ask out a friend who is single: no need to be friends first. A first date is a card with three ways to go about it, and one of them suits the person: a profile says what they are like, and a stranger at the bar gives it away by how they look. Read them right and your chances are a good deal better. From there: move in together, a ring, a wedding, children. Children have skills of their own that grow with what you do together and where they go to school.
- **The low road:** nobody has to be good. Pick pockets at the station, lift from the shops, drink until closing, start a fight, stray from your other half, lean on your mother for money, cheat in an exam, bend the rules at work (every career has its own way), knock up an antique and sell it to Mr Pym. Sal's back room at the harbour has worse: errands, selling mermaid dust, burglary, cars stolen to order, bare-knuckle fights, a loan with no forms, an insurance fire, night runs out to a trawler if you have a boat, a place in his crew (a career of its own, where every shift is a crime) and, for those he trusts, the bank. Every crime blackens your name and draws the law's eye, and the more it is watching, the likelier the next one goes wrong. Get caught and you can go quietly, run, try a bribe, send for a lawyer or blame Sal. Small things are a fine and a record, which closes some careers; big ones are seasons in Starling Gaol.
- **Starling Gaol:** a sentence is not skipped; you live it. Inside there are four blocks of time a season and nowhere to spend them but the yard, the library, the laundry, the education wing (which gives a real certificate) and the landing. Two things matter: your record with the governor, which is what the parole board reads once half your time is done, and your standing with the other prisoners, which is what keeps you from being fair game. Most things that raise one lower the other. You can fight for your place (and risk a season in the block), run tobacco, inform, appeal, or spend seasons on a way out and go over the wall: free, hunted, and with the rest of the sentence still owing if they find you. Parole means two years on licence. Prison has its own cards: a new cellmate, visiting day, a riot, old Wilf's letter. Inside there is work to rise in (the laundry, the kitchens, where you serve the hotplate by hand, the library, the gardens, the workshop), six people on the landing with stories of their own who remember you between sentences and outside, courses by post, the chaplain and a group that helps with a habit, letters and visiting orders, parole you prepare for with somewhere to live, work and someone to speak for you, and a way over the wall that is a plan, with tools, a partner and the guards' habits.
- **Old flames and bad blood:** a sweetheart you part from badly is an ex for a few years, to win back, to see once more for old times' sake, or to forget. And now and then somebody takes against you: a man you hit in the pub, a colleague you crossed. An enemy does you small harms (your tyres, your boss, your good name) until the grudge cools, you bury the hatchet, or you see them off with dirty tricks, rumours, your fists, or a word from Sal.
- **Chirper:** with a phone you can post: your dinner, a joke, a strong opinion, a picture from the gym. Each leans on a different skill, and the bigger the crowd, the faster it grows. A following brings fame, and from 5,000 followers companies pay for sponsored posts (the slimming tea pays best and costs your good name). Go quiet and people drift off.
- **Good years and bad:** the Bay has booms and slumps. They move share prices, house prices, what a business takes, bonuses, pay rises, and whether people are laid off. The **Gazette** (at home, at the station, or from the Me tab) reports it every season, with the markets, what is biting, what to sow, what is in Mr Pym's window, the lotto jackpot, the police notebook and the small ads.
- **Weather:** every season has its weather, and the Gazette reports it. Rain waters the allotment for you; a heatwave dries out a bed you did not water and makes for perfect surf; gales keep the boats in harbour and leave far more on the beach; snow makes a bicycle useless; fog suits a thief.
- **A festival every season:** the Spring Fair, Regatta Day, the Harvest Show and the Winter Lights, each marked on the map when it is on, each with three contests for three different skills. One entry a year, and a reigning champion is given a harder time of it.
- **The allotment:** rent a plot at Pebble Park. What can be sown depends on the season (tomatoes in spring, pumpkins in summer, garlic in autumn or winter), each crop takes one or two seasons, and weeding and watering makes for a bigger harvest. A crop left too long is lost. A show marrow sown in spring can be entered in the Harvest Show in autumn, against Mrs Pargeter.
- **Curios:** Mr Pym on the High Street buys and sells twenty old things in five sets of four. His prices wander above and below what a thing is worth, so there is money in buying well and waiting. A complete set sells for twice its parts, or can be given to the museum. He will also buy anything else you own, for well under half what it cost. Curios also turn up on the beach, at car boot sales and in other people's houses.
- **The mayor's appeal:** money is for something. The Town Hall keeps a list of what the town needs and cannot afford, from a bench by the pond to a new lifeboat, a wing for the hospital and a rebuilt pier. Pay for one and your name goes on it. Each does the giver some good too (cheaper courses, cheaper care, better fishing), and an heir who carries on the family finds it still standing and still working for them.
- **The notice board:** three small jobs are pinned up outside the Town Hall every season (a fence to mend, a cat to find, a piano to carry upstairs). Each leans on a skill, pays a little, and is a way to earn and learn before you have a career.
- **A sideline:** every career has one piece of work on the side for those who have got somewhere in it: a chef caters a wedding, a lawyer takes a case for nothing, a skipper takes anglers out for the day.
- **Things happen:** some five hundred and fifty cards with choices (about two hundred of them turn up by chance, the rest follow from what you do), some of them gambles on a skill (the card shows your chance). There are seven longer stories to find: old Marlow on the pier, a bottle on the tideline, a busker with a saxophone, Mrs Pargeter of plot 9, a stray dog from the quay, a school-leaver put in your charge at work, and the mayor's drains. Shady Sal at the harbour pays well for errands, until the constable turns up.
- **Also:** fishing from the harbour wall or out in the bay, with a fish book of twelve kinds that run in different seasons. Fishing is done by hand: watch the float and tap when it dips; a clean strike rarely comes up empty and a fluffed one usually does (the menu can switch this off, and then every strike is a fair one); busking, painting and selling the paintings, writing a novel, holidays from the station, making a record (a hit, like a bestseller, pays royalties for years), slots, Higher or Lower, blackjack and the gull races on the pier, the Bay Lotto, combing the beach, a new cut and colour at Curl Up & Dye, standing for mayor.
- **Up the hill:** a button at the top of the map goes up to the old town, on a map of its own: St Brigid's, the library, the Pavilion theatre, the Rovers' ground, Market Square, Windle Farm, Gorse Head, Smugglers' Cove and Dobbs & Daughter's garage.
- **The townsfolk:** thirteen people of the town (the vicar, the librarian, the farmer, the mechanic and her dad, the harbourmaster, Old Marlow, Betty, Mr Pym, Mrs Pargeter, the Rovers' manager, the director of the Players, the cheese woman and the mayor), each with a friendship that grows by calling and by presents they like, a story of five chapters, and favours to do across the town. A friend in town is worth having: a discount, a perk, a keepsake, a field, a café.
- **Clubs and reading:** six clubs (the choir, the Pavilion Players, the Rovers' Sunday XI, the book club, the sailing club and the pub quiz team). Turn up, rise through the ranks, and play your part by hand on the big day of the club's year: a penalty shoot-out, holding a note, learning your lines, tacking round Gorse Head, a quiz of a hundred questions. The library has a reading list of thirty-one books.
- **The coast:** birds on Gorse Head, by season and weather, with a bird book; caves to feel your way through by lantern before the tide comes in; beachcombing, rock pools and a sandcastle cup at the cove; and the lifeboat, with training, call-outs in bad weather and medals for gallantry. And the mystery of the *Merrow*, a brig lost off the Head two hundred years ago: clues in the archives, the burial register, Old Marlow's stories, an old chart, the tide tables and the caves point to where her treasure lies, which is different in every life.
- **Driving:** lessons with Jess at the garage, a theory test and a driving test played by hand, then a car from the forecourt (with the odd bargain and the odd lemon), MOTs, breakdowns, day trips, lifts, evening driving for money, a classic to restore over several seasons, and penalty points, bans and worse for driving home from the pub.
- **Farm and market:** seasonal work at Windle Farm (stack Tom's trailer by hand), hens, bees, a goat or a pig at home if there is room, and a Saturday stall on Market Square: what you grow, make and keep, priced cheap, fair or dear, and sold by reading each customer in the queue. The Windle Show gives rosettes.
- **Who you become:** sixteen traits grow out of how you actually live (Bookish, Grafter, Night owl, Romantic, Hothead...), at most three at a time, each with a small effect and options of their own on some cards. St Brigid's has Sunday service, volunteering, the bells (played by hand), and life's big days: a church wedding, a christening, a funeral with a eulogy you choose, and a grave to visit. A long low spell or years of overwork can bring a season of the blues or burnout, lifted by people, the vicar, exercise and time.
- **A working life:** every career has a story of its own over twenty years, with a mentor and a rival who remember you, real dilemmas (a death on the operating table and the inquiry after it, a planted bag, a startup in a net loft) and a send-off when you retire.
- **The chapters of a life:** at thirty, forty-five and sixty a card looks back at the chapter just gone and offers new dreams for those done or out of reach. Old age has its own play: an operation, downsizing, the grandchildren to mind, a memoir, a last adventure, and a last illness you can see coming and meet as you choose.
- **Your people want things:** a partner has dreams of their own (a band's tour, a job in the city, a degree, a shop, a boat round the world, a garden), each a chain of cards over the years where supporting, paying for or holding them back has lasting effects; rough patches mend with time together, and anniversaries can be remembered or forgotten. Children grow up through a card at every stage, and the choices decide their skills and what becomes of them. Ageing parents need looking after (your time, a carer, a care home or a room in your house), and friends ask for loans, stakes in their ventures, a speech at their wedding, and you at three in the morning.
- **The low road has a plot:** proper jobs are planned in Sal's back room over seasons: a target (a judge's villa, a security van, the Lucky Gull's counting room, the bank's vault, the Merrow Room), three things to find out about it without being noticed, a crew asked from the people you know (one of whom may be a grass), a way in, a getaway and the night itself as a run of cards. The haul is hot and has to be washed. Detective Sergeant Edie Kitto keeps a file on you across the years, who can be befriended, bought or misled; a rival crew from Kettleby moves in on Sal's patch; a lawyer is a gamble for anyone with a record, and prison remembers you between sentences.
- **A town that grows old:** an election every four years, with candidates whose promises (a lido, a bypass, a tidal barrier, lower rates, the pier rebuilt) are kept or quietly dropped; you can vote, campaign, bet or, as Deputy Mayor, stand. Every few years something big: a storm that wrecks the pier, a supermarket on the edge of town, a film crew, a new estate, the railway threatened, a flood, a royal visit. The High Street's shops come and go and the regulars at the Gull grow old. "Years in the Bay" keeps a headline for every year you lived there.
- **The middle years:** from about forty, people drift unless you give them your time (presents only go so far), and a run of years with nothing in them starts to tell: a card offers a red sports car, a marathon, a band or a long talk. There is more to take on: a council seat for the harbour ward, a year out of work, a trust in your name, a grown child's first house. What the town asks of you, and what a bigger house costs to run, follow what you have.
- **Living well:** money matters at every means. Prices for care, presents, a child's wedding and university follow what a life has, and someone of means misses four things they are used to (a home to match, a holiday in the last year, something given, something for fun); while one is missing, mood cannot reach the top. A yacht can be bought at the harbour and sailed with the family.
- **Crime that pays less and remembers:** smaller takes, a street that talks after a run of burglaries, money from crime that stays traceable and can be confiscated, blaming Sal that gets harder each time, and Sal's trust deciding pay and promotion in his crew.
- **A way up without a career:** a room at Mrs Pargeter's with her kitchen and a corner for hens, hens kept in Tom's yard, jam and baking in his farmhouse kitchen or the church hall, and holly wreaths for the winter market.
- **Where the time goes:** tapping the time pips shows where a season's blocks come from and go.
- **Starling Moor:** a third map, out past Windle Farm, with nine places: the Askwith Observatory, the Gossips (standing stones), Blackrake Quarry, Fennick Water, Curlew Camp, Hollowell Wood, Sallow Halt, Moor End and Haverleigh Hall. Getting up there takes a block of time unless you drive, snow shuts the road, fog loses walkers and a hot summer can set the heather alight. There are ten walks to complete, fossils and finds to collect, constellations to log (and a comet once in a life), work at the quarry from labourer to foreman, the Askwith family's story at the Hall over five chapters (and a share in the Hall for those with means), the drowned village of Fennick to piece together, Tom Windle's fight for the old drove road, and the Curlew Award for the young. Foraging, joining up the stars and dry-stone walling are games of their own.
- **Going away:** trips from the station, from a borrowed tent or a caravan by the sea to a cruise or the trip of a lifetime (and a gap year for the young), booked now or ahead, for yourself, your partner, the family, friends or a parent. A trip takes most of a season and plays out as a few cards that remember who came (lost luggage, a storm, a holiday romance, an old friend met abroad), and comes home as a named memory, a postcard on the fridge and a souvenir. Honeymoons, a family caravan tradition the children grow out of and bring their own children back to, cruise brochures after retiring, and a place of your own away (a static caravan, a cottage, a villa) for those with means. Packing the case and finding your lot on a crowded beach are games of their own.
- **The house, the garden and the street:** a house ages, and damp, the roof, the boiler, the wiring and subsidence go wrong as cards: a reliable builder, a cheap one, a charming one who may vanish with the deposit, doing it yourself, a patch, or leaving it (which gets worse and knocks the price). Renters get a landlord instead, good or bad, with rent rises and notice to quit, and a good landlady may offer to sell. Bigger building work suits the house (a loft room, a conservatory, a workshop, a granny annexe, a pool, the manor's roof); a garden grows from what goes in (roses, fruit trees, a pond, a greenhouse) and goes to the Harvest Show and Bay in Bloom. Each home has three or four neighbours with quirks, wants and stories that run for years (a hedge feud, a drumming teenager who grows up, the ladder that comes back painted blue), and dinner parties are a seating plan to solve.
- **A business worth running:** a business has a name you choose (never used twice in a family), staff taken on from a few applicants, each with a wage, a nature that shows in time, morale and a story (a rise, an offer from a rival, a romance, the till coming up short, a retirement do), and an office where prices, quality and hours are set. Trade follows the seasons, the weather and the economy; takings go into the business's own till, and the accounts at the end of each year decide what to do with it. Named rivals can be seen off, bought out or merged with, a city chain may bid, it can grow to a second premises and a board, or go under. A grown child may join it, and the heir inherits it.
- **The flutter:** big bets every season and chasing losses become a habit, which makes a season without one miserable and the people at home find the statements. The Tuesday group at St Brigid's helps, and the Lucky Gull will bar you if you ask.
- **Dreams, a to-do list and trophies:** each life picks three dreams to chase (the start screen can offer others), and new ones come with each chapter. A to-do list walks you through the first few years. Some hundred and seventy trophies are kept across every life.
- **The end, and what comes after:** the Gazette prints an obituary made from what you actually did. Each life ends with one of twenty ribbons (The Tycoon, The Benefactor, The Founder, The Healer, The Kingpin, The Sensation, The Old Lag, Heart of the Family, A Quiet Life...). Every ribbon unlocks an heirloom that a later life can bring along. A will, made during the life, says who carries on and who gets the house, the business and the money; death duty takes its share of a big estate (the Me tab shows what would be left), and the family home and a business handed on pass free. The heir carries on as themselves: a grown child or grandchild at their own age, at home in the Bay, with their job, their family and a letter from the life before; a child under eighteen comes back at eighteen.

A life begun in the first version of the game carries on in this one: it is asked, once, who it is.

`node tools/test-new-in-town.mjs` checks the rules one at a time, then practice players live whole lives: one sets out to climb each career, which proves every ladder can be climbed, and one does things at random, which proves nothing it can do breaks the game. It also runs the share prices forward twenty years, three hundred times over, to check that they mostly end up higher. One random player in three takes the low road as well, and most of those end up living through a prison sentence. The house's edge at blackjack, the gull races and the lotto is measured over thousands of goes. Every puzzle the work games can deal (pipes, bug boards, change to count, line-ups, altered clauses, sums, tunes, share prices) is checked to have exactly the answer it should. A saved life, loaded again, must carry on exactly the same. Each of the newer parts has its own checks in `tools/new-in-town-tests/`, run along with the rest: every club's occasion, every townsperson's whole story, a Merrow that can always be solved and never given away by one clue, a car that is never both had and not had, a stall that cannot be farmed, a life saved before each part existed opening cleanly.

## Haywire

A first-person shooter for the computer: it needs a mouse and a keyboard, so it doesn't play on the phone. You and the blue robots against the orange ones that have gone haywire, all of them played by the game. There are four ways to play, picked on the menu:

- **Deathmatch:** eight robots a side. Every robot your team scraps is a point, and the first team to the target (50, 75 or 100) wins, or whoever is ahead after ten minutes.
- **Hold:** eight a side in Foundry Yard, for three points: the warehouse, the trench and the works. Have more robots at a point than they have and it becomes yours, and then it scores for as long as you keep it. The first to 200, 300 or 400 wins, or whoever is ahead after fifteen minutes.
- **Advance:** attack and defence on a map 600 metres long (more below).
- **Last Stand:** you and three others against wave after wave, on any of the deathmatch maps, with guns. Each wave is bigger and tougher than the last. Besides the usual robots there are Rushers with knives, Crushers with axes, and every fifth wave (and more often later) a Brute: bigger, slower, and very thickly plated. Between waves everyone is mended and stocked up, and you choose one of three upgrades for the team with **1**, **2** or **3**. Hold **E** by a team-mate who is down to get them up; if all four are down at once, it is over. Reaching wave ten counts as a win, and your best wave is kept.

All but Last Stand can be played with guns (Firefight) or with swords and bows (Old Iron).

| | |
|---|---|
| **W A S D** | Move |
| **Mouse** | Aim |
| **Left button** | Fire |
| **Right button** (hold) | Look down the sights: slower, but far more accurate |
| **Shift** | Sprint (forwards, gun down) |
| **C** | Crouch, and **C** again to stand: steadier, and a smaller target. Sprinting or jumping stands you up too |
| **Z** | Lie down, and **Z** again to stand: slow, but steadiest of all, and hard to see or hit. Getting down and up takes a moment |
| **C** twice, sprinting | Slide: low and fast for a moment, ending crouched (or back in a sprint, if Shift is still held) |
| **E** | Take a weapon someone dropped, in place of yours |
| **Space** | Jump: enough to get onto a crate |
| **R** | Reload |
| **Q**, **1** and **2**, or the wheel | Swap between your main gun and the pistol |
| **F** | Use your gadget |
| **X** | Call in shelling, once you've earned it |
| **G** | Throw a grenade |
| **V** | Strike with the gun itself: for whatever is right in front of you, and double from behind |
| **Tab** (hold) | Scores |
| **Esc** | Pause, settings, full screen, and a change of class |

- **Gadgets:** every class with guns has one, on **F**, which comes back after a while. Assault's **Overclock** makes it fire, reload and run faster for 6 seconds. Runner's **Dash** is a burst of speed, whichever way it's going. Breacher's **Shock Pulse** stuns and shoves every enemy within 7 metres that it can see. Gunner's **Barrier** is a wall of light that its own side can shoot through and the other can't, until it breaks or ten seconds are up. Marksman's **Scan** shows enemies through walls for 5 seconds. Medic's **Mend Field** repairs your side for 8 seconds where it was set down. Bots use theirs too.
- **Streaks:** scrap four in one life, with guns, and your whole team sees every enemy on the radar for 12 seconds. Scrap seven and you can call shelling down wherever you're looking, with **X**. Then it starts again.
- **Classes:** pick one before the match and again whenever you've been scrapped (keys 1 to 6). Assault has the Riveter, a rifle good at any range. Runner is faster, with the Buzzer, a submachine gun that is deadly up close. Breacher has the Scatterjack, a shotgun for doorways. Gunner is heavier, with thicker plating and the Hammer, a machine gun that holds eighty rounds. Marksman has the Longbolt, a scoped rifle: one shot to the head from anywhere. Everyone carries a Spark pistol, which never runs out, and one or two grenades.
- **More maps for deathmatch:** besides Foundry Yard, team deathmatch can be played in any one of the five arenas of the Long Works (see Advance, below), picked on the menu. Blue comes in at the west end and orange at the east. They aren't the same from both ends, as Foundry Yard is, so one end can have a little the better of it.
- **Feats:** scrapping something in style is worth a few points more towards your rank: two, three or more in quick succession, a long shot, the first scrap of the match, paying back whoever last scrapped you, a comeback after three times scrapped, a blow with the gun, a grenade, or doing it when nearly scrapped yourself.
- **Also on screen:** the name and class of whoever is in your sights, under them (blue for your team, orange for the other). Scrapped, you're told who did it, with what, and how much plating they had left. The settings have a loudness control.
- **Advance:** a second kind of match, picked on the menu, for either set of weapons, played like an operation: attack and defence on a map of its own, the Iron Front. It is 600 metres long, with four great sectors, each about the size of a whole deathmatch map, and the fight moves east through them as each one falls. You choose your side, and how many robots there are a side: 16, 24 or 32 (fewer runs more smoothly on a slower computer).
  - **The four sectors:**
    1. **The Rail Yard:** lines of wagons on the tracks, with huts and stacks across the lanes between them; the station, the platform and the goods shed.
    2. **Ashby:** a village of houses, two floors and some in ruins, along a main street, with the church, the square and the mill.
    3. **No Man's Land:** shell holes, wire and two lines of trenches, with a concrete bunker, a ruined farm, and a redoubt of sandbags on a hill.
    4. **The Citadel:** a walled fortress behind tank traps. Get in by the gate or the two breaches, then the barracks, the armoury and the great hall.
  - **Objectives:** each sector has two or three. The attackers take one by having more robots at it than the defenders (about 22 seconds for one alone, 11 for a crowd); the defenders win it back the same way. Holding them all at once takes the sector.
  - **Falling back:** when a sector falls, the whole fight moves on to the next. The defenders have fourteen seconds to fall back, and every one the attack catches still in the lost sector is worth three lives to it. That is the only way the attack gets lives back.
  - **Keeping to the fight:** each side must stay in the sector being fought for (the attackers may also hang back a little behind it). Out of it for six seconds, and a robot is scrapped; a warning counts it down.
  - **Battalions:** the attack has three, each with eleven lives for every robot on its side with guns (352, at 32 a side), or seven in Old Iron. Every attacker scrapped costs a life. When a battalion's lives are gone, everyone regroups: both sides come back in at the sector being fought for, it starts over with the defenders holding it again, and the new battalion comes in behind a barrage. Take every sector and the attack has won; lose all three battalions, or run out of the 75 minutes, and the defence has.
  - **Squads:** every robot is in a squad of four. Scrapped in Advance, a map of the sector shows the objectives, your team, the other side where it was last seen, and your squad mates by name. Choose with **A** and **D** to come back in beside one, as long as nothing has hurt them for five seconds and none of the other side is close; otherwise you come in at your side's line.
  - **Evening it up:** scrapped defender bots are out for longer than attackers (13½ seconds with guns; 28 in Old Iron, where fights are slower; seven at most for you), which is what lets an attack break through.
  - **On screen:** the attack's lives against the sectors still held, the sector and battalion, each objective with how far it is taken, a marker and distance for each out in the yard, and a beam of light on each. The radar shows the two ends of the sector.
- **Medics:** both modes have a Medic class (a quick semi-automatic rifle with guns, a mace in Old Iron). A scrapped robot lies where it fell for twelve seconds. A medic who holds **E** beside it for a second gets it back on its feet with half its plating; attacking, that gives the life back too. Robots near a medic mend sooner and faster. Down, you wait while a medic is near, or press **Space** to come back in. A medic sees a green light over each of its own who are down.
- **The bots** go for the objectives in Advance. Each squad keeps to one. Attackers go forward from cover to cover until it is theirs; defenders guard theirs from cover, and go right in when one is being taken. Neither side goes chasing far from its objective. Bot medics go to the scrapped near them and get them up, and attacking bots come in beside a squad mate who is well forward.
- **Old Iron:** a second mode, picked on the menu, with the same yard and the same match but no guns. Its five classes are below; everyone also carries a dagger (**Q**), and **G** throws a fire pot that bursts where it lands. **Middle button** or **T** throws a pike, hatchet or knife.
- **Blows from a side:** every blow with a blade comes from one of four sides, and the way the mouse last moved picks it: left for a blow from the left, right for one from the right, up for one from overhead, down for a thrust. Marks round the sights show the side picked.
  - **Winding up:** a blow winds up before it goes. Hold the left button to keep it wound up and let go to strike; a click strikes as soon as it is ready. Overhead blows hit harder and are slower; thrusts are quicker and reach further.
  - **The swing:** the blade sweeps across from its side, and hits only what it passes through. What you see is the very sweep that decides what it hits, and it leaves a streak in the air.
  - **Guarding:** hold the right button to guard, and move the mouse towards the blow coming at you: a red mark round the sights shows the side it will come from, and an enemy's blade glows as it winds up. A guard on that side stops the blow and leaves the one who swung it reeling. A guard put up just in time is a parry: they reel for longer, and your next blow winds up quicker.
  - **Feints and kicks:** the right button while winding up calls a blow off. **V** kicks: short and slow to come back from, but it goes through any guard or shield and knocks them off balance.
  - **Trading blows:** a blow that lands stops whatever the other was winding up and knocks them back a step, so the quicker blow wins.
  - **Classes:** the Knight's shield stops blows from any side, and arrows, but not from behind. Blows from behind do more with daggers.
  - **Bots** guard against what they see coming (on the right side more often, the abler they are), feint, kick at a shield held up, swing at the side your guard isn't on, and punish a blow that misses. No more than two go for you at once.
  - **Knight:** a longsword, and a shield on the right button that stops blades and arrows from the front.
  - **Archer:** a longbow. Hold the left button to draw and let go to loose: the further it is drawn, the faster and harder the arrow. Arrows drop, so aim a little high at range; the right button looks closer.
  - **Lancer:** a pike with the longest reach (best for thrusts), and three of them to throw.
  - **Berserker:** a slow greataxe whose blows from the side cut through everyone in their way, three hatchets to throw, and the thickest plating.
  - **Scout:** the fastest, with twin daggers that do double in the back and ten knives to throw.
- **Shooting:** shots scatter more from the hip, in the air and the longer you hold the trigger, and less down the sights, crouched and lying down. Moving spoils your aim most of all, even down the sights: the sights sway as you go, the shots scatter several times as wide, and it takes a moment to steady after you stop. Walking crouched spoils it less. The four ticks of the sights show how much. Each gun kicks in a pattern of its own, the same every time, so you can learn to pull against it. Guns do less at long range, and half as much again (twice, for the Longbolt) to the head.
- **Dropped weapons:** a scrapped robot drops its main weapon, with at least a magazine in it, and it lies there for 45 seconds. Walk over one like your own and you take its rounds; press **E** by another to take it in place of yours. Bots that run dry go and find one.
- **Mending:** your plating mends itself once nothing has hit you for a few seconds, so get behind something. Scrapped, you're back in five seconds, somewhere away from the other team.
- **The yard:** Foundry Yard, laid out by hand, 88 metres by 64, with cover scattered across the open middle. There are three ways across. To the north, a two-floor warehouse with windows over the yard. Through the middle, the open yard, with containers, a truck and a trench for cover. To the south, a workshop with stairs up to its roof, and a pump house. A gantry crosses overhead from one warehouse to the other. The east half is the west half turned round, so neither team has the better end.
- **Pinned down:** rounds going close past a robot's head pin it down: its aim gets shakier, and bots duck. You hear them crack past, and the edges of your view darken.
- **The bots** play by your rules. They see only what is in front of them, take time to react, swing their aim round and miss. They don't walk about shooting:
  - **Cover:** in a fight they get into cover and shoot from it. Behind something low they crouch and stand up to fire; at a corner they step out to fire and back to hide. Where there is no cover they stand their ground. They move from one piece of cover to the next at a run.
  - **Squads:** squads keep together. In a fight, two of each squad keep the enemy's heads down, firing on where they were last seen, while the other two go round the side.
  - **Pulling back:** hurt, or outnumbered, they pull back out of sight to mend.
  - **Grenades:** they throw grenades at enemies crouched behind cover, and run from grenades.
  - **Holding:** one that has held the same spot a good while moves up on the enemy. Marksmen hold the windows and roofs.
  - **Skill:** Easy, Normal and Hard change how fast they react, how well they aim, how often they think of cover, and (with blades) how quick they are with each blow. Your own team is always Normal.
- **On screen:** the radar shows your team in blue, and the others in red where one was last seen or heard. The list at the top right says who scrapped whom. After the match you get the scores for everyone, and your points go towards your rank.
- **The picture:** it looks after its own speed. On *Automatic* (in the settings) the game lowers the detail if your computer is struggling and raises it again if there's room; or choose High, Medium or Low yourself. Every surface, model and sound is worked out when the game starts, so there are no picture or sound files to download.

`node tools/test-haywire.mjs` checks that the yard is the same from both ends and that every corner of it can be walked to, checks the rules one at a time (moving, the guns, reloading, mending, grenades, assists, the end of a match, the old arms: blows from each side, holding one back, reach, guarding on the right side and the wrong one, parries, feints, trading blows, shields, kicks, the bow's draw, throwing; lying down, sliding, dropped weapons; a blow with the gun; deathmatch in each arena of the Long Works; and Advance: taking and holding an objective, a sector falling, falling back, straying, battalions, the barrage, and where each side comes in; each gun's kick, each gadget, streaks and shelling, Hold, and Last Stand), and then has the bots play a dozen whole matches of each kind in each mode. They must finish every one, with nobody stuck or outside the yard, the two teams must come out about even, hard bots must beat easy ones, and the same match must play out the same way twice. In Advance the attack must get through in some matches and not in others.

## First Chair

Skiing, at 30 real American resorts. Every trail is where it really is, with its real name and its real colour, on the real shape of the mountain, and the lifts run where the lifts run. The skiing is quicker and more forgiving than the real thing.

It's made for a tablet on its side with a keyboard and an S Pen, though thumbs work too, and so does a phone.

**Pick a resort** on the map of the country. Gore Mountain, Arapahoe Basin, Copper Mountain and Eldora are marked in red and come first, because you've skied them. The heart on each resort's card adds or takes away others. The card also shows the weather there right now, if there's internet. Everywhere is open from the start.

**Mt. Hood** is the whole volcano: Timberline, Mt. Hood Meadows, Skibowl, Cooper Spur and Summit Pass on one map, along with the runs people really ski off the summit. Buttons above the trail list take you to each. Top to bottom goes from the crater to Government Camp, 5.7 miles and 7,100 feet.

**The trail map** is the mountain itself. Drag to move, pinch to zoom, turn two fingers to turn it. Pass the S Pen over a trail to see its name, tap it for how long and steep it is and its medal times, then **Just ski** or **Race it**. Start typing on the keyboard to find a trail by name. Tap open snow to be dropped there, or tap a lift to ride it. **Draw down the mountain with the S Pen** and your line becomes a race, with gates and medal times of its own. *Sky* and *Time* can follow the real weather and clock at the resort, or be whatever you like.

**A ski day** is the game in it. **Start a ski day** on a resort's card and you're on the first chair at 9:00; the lifts shut at 4:00, and the light goes round with the clock. On every chair somebody has a job for you. Pick one of three, or **Just ski**:

- **Ski school:** five children follow in your tracks. Lose the line and you lose a child.
- **Cocoa run:** get the cups down hot. Falls, bumps and heavy landings spill them.
- **Photo shoot:** photographers wait by the jumps. The pictures they take are yours to look at afterwards.
- **Grudge match:** race somebody from the lift line.
- **Crowd pleaser:** score enough in tricks for the people on the deck.
- **Sled run:** reach whoever's hurt, then bring them down on a sled, gently.
- **Speed trap:** pass each radar gun faster than the sign says.
- **Avalanche:** get to the bottom before it does.

The first four are there from the start and the rest come with experience. Blue arrows on the snow show the way, and the targets come from the practice skier doing the same run, so they're fair on a green and on a double black. Jobs pay by the star, good ones in a row pay more, and each day something pays double. When one's done, **Next chair** (or E) takes you straight to the nearest lift.

Money buys skis in the **Ski shop**, and they really do ski differently: one pair holds an edge, one floats over soft snow, one is fast, one jumps. Money earned also moves you up from Visitor to Legend. None of this touches **Free ski**, which is the whole mountain with no clock and nobody asking for anything.

**Lost?** The round map in the corner turns as you do: up is the way you're facing, your trail is lit in yellow, and the red badge points to the nearest lift. Tap it (or press M) for the whole trail map, with an arrow where you are. Your run waits: **Keep skiing**, M or the back arrow puts you straight back in it, clock and all. The corner map can be turned off in Settings.

| | Keyboard | S Pen | Thumbs |
|---|---|---|---|
| Steer | ← → or A D | Hover left or right of the middle | Left thumb |
| Tuck, for speed | ↑ or W | Hover near the top | Thumb up |
| Brake | ↓ or S | Hover near the bottom | Thumb down |
| Slide round a tight corner | ↓ while turning | Low, and to one side | Down, and to one side |
| Jump | Hold Space, let go | Press, then lift | Hold Jump, let go |
| Boost | Shift | Side button | Boost |
| Spin and flip, in the air | ← → and ↑ ↓ | Press and drag | Left thumb |
| Grab, in the air | Space or Shift | Side button | Jump or Boost |

**V** switches to a helmet cam and back (it's in the pause menu too). **M** goes to the map, **R** starts again, **P** pauses, and **E** gets on a lift when you're beside one.

**Skiing it well**
- **Carve.** Hold a turn and the skis bite, the legs go out to the side and the turn tightens as they load up. When they spark gold, swing into the other turn and they fling you out of it: for a moment there's no weight on them, and they come round quickest just then. Linked turns are quicker than drifting straight down, and each one tops up the boost. A tuck is still quickest where it's steep and straight.
- **Finish the turn.** The shape of your turns sets your speed. Short, shallow ones pump you down the hill; hold one until your skis point right across and it takes the speed off without braking. Let go and the tips fall back down the hill. At speed the skis want a long, wide turn, so start it early.
- **Slide.** Brake while you turn and the tails swing round, for corners too tight to carve. Brake on its own for a stop.
- **Pop.** Let go of jump right on the lip of a kicker (a moment late still counts) for the highest jumps. A dark ring shows where you'll come down.
- **Logs and rails.** Most runs have logs lying down the side, and the terrain parks have steel rails and boxes. Ski up the little ramp, or drop on from above. Steer to turn your skis across, then tap against the way you tip (the bar shows how you're doing). Changing sides is a switch-up, and getting all the way to the end is worth more. Losing your balance ends exactly how you'd expect.
- **Corks.** Spin and flip at the same time and it goes off its axis: rodeos and corks backwards, mistys and bios forwards. They're worth half as much again.
- **Tricks.** Let go of a spin or a flip and it's brought round for you if you've started it properly. Land with your hands off and you've stomped it: more points, and it throws you on down the hill. Still spinning or grabbing when you touch down only just counts, and costs some speed. To go into a jump already spinning, hold a turn as you load it.
- **Chains.** Each trick is worth more than the last, for as long as the chain lasts. Carving keeps it alive from one kicker to the next.
- **Catch fire.** Get the boost to the top with a chain of three going and your skis light. While they burn the boost costs nothing and every trick counts for half as much again. Keep landing tricks to keep it lit; a fall puts it out.
- Other skiers keep to the sides and move over when they hear you coming. Clip one and it's a bump of the shoulders; you have to go square into somebody's back to take you both down.
- Moguls slow you if you run straight at them, so turn. You'll hear and feel each one in the knees.
- The snow is different everywhere: groomers hiss and rattle, powder is quiet and deep, and throws up a wall of snow behind each turn.
- Playing by pen or touch, the tablet hums in your hand as the edges bite, if it can (turn that off with **Vibration** in Settings).

The game teaches these one at a time as you ski, and lists them under **Moves** when you pause.

**On the way down.** Tricks and turns fill the boost bar, and so do snowflakes, cocoa and passing close to trees. In a race, ski between the gates (a missed one adds two seconds); your best run comes along as a ghost. Dex, Ingrid and Grandpa Joe race you down. They get better as your medals do, they fall over by themselves now and then, and if you run into the back of one fast enough they go flying (**Rivals in races** in Settings turns them off). If you stray off a race course you're put back on it. Stop at the foot of a lift to ride it. Go too far out of bounds and something comes after you.

**Things to do.** Every mountain has a list of ten, made from its own trails and lifts: the steepest trail without a fall, a race against the locals, a cork off a particular trail, a crash under the longest chair that its riders rate a 6. They're under **To do** on the trail map; tap one to see where it is. When you're on a trail with something to do on it, the corner says what. Do enough of them and there's something new to wear.

**Watch it again.** Land something good and a button offers it back to you (or press **T**), filmed from beside the jump, from the air and from where you land, in slow motion. **Save video** keeps it as a file. **Carry on** puts you straight back where you were. The best of the run is in the pause menu.

**Wiping out.** Hit something hard enough, or land badly, and you come apart. Skis, poles, hat and gloves go everywhere, you bounce off whatever is in the way, the picture turns to an X-ray at each break, and the skeleton in the corner keeps count of the bones. Other skiers can be knocked over too (they get up again).
- You're still in charge, more or less: steer to aim yourself, and tap jump to flop a bit further. Boost gets you up early.
- Press **B** in the air (or tap **Bail**) to let go on purpose.
- When you stop, you get the bill: what broke, what you hit and how fast, how far you slid, and marks from the people on the nearest chairlift, with a replay from the side. **Get up** (Space) carries on down the hill from where you landed, in one piece. **Do it again** (R) puts you back just before it went wrong.
- The bone button keeps your **Worst falls**. Break a hundred bones and there's something to wear for it.
- Small falls get straight up by themselves, and falls in a race are quick. If you'd rather not, turn off **Big wipeouts** in Settings.

Every resort has eight stamps to earn, and trails, medals and golds unlock things to wear.

**What's on the mountain.** Snow guns stand down the edges of the runs, and some are going in the early morning and at night. Every lift has a queue in the ropes at the bottom, and a map board and a signpost at the top showing the real trails from there. There are numbered towers with mats round them, patrol huts, parked snowcats and racks of skis. By mid-morning the middle of a groomed run is skied out and tracked up, and the corduroy lasts longest down the sides. Orange SLOW fences stand above the lifts: ski into one and it goes over, and takes some of your speed with it.

**Where the mountains come from**
- Trails and lifts: [OpenSkiMap](https://openskimap.org), © OpenStreetMap contributors ([ODbL](https://opendatacommons.org/licenses/odbl/1-0/)). A few names, colours or lines may be out of date or missing, because the map is.
- The shape of the ground: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), mostly from the US Geological Survey's 3D Elevation Program.
- Where the trees are: [ESA WorldCover 2021](https://esa-worldcover.org) (© ESA WorldCover project, contains modified Copernicus Sentinel data (2021), CC BY 4.0).
- Buildings: [Overture Maps Foundation](https://overturemaps.org), © OpenStreetMap contributors and others (ODbL).
- State outlines: US Census Bureau. Live weather: [Open-Meteo](https://open-meteo.com) (CC BY 4.0); only the resort's position is sent.

The kickers, moguls, gates and yeti are made up, and so is where the snow guns, huts and signs stand. The game has nothing to do with the resorts, and it's no use for finding your way around a real mountain.

`npm run test:first-chair` sends a practice skier down every trail that can be raced at the first four resorts. `node tools/test-first-chair.mjs all` does every resort, about 2,900 races in under a minute. To rebuild the mountains, or add one, see the top of `tools/first-chair/build-data.py`.

## Files

- `index.html`: the arcade menu
- `games/arrow-cube/`: Arrow Cube (`topology.js` turns a shape into cells and planes, `rules.js` holds the rules, `generator.js` builds the shapes and levels, `render.js` draws them with WebGL)
- `games/hexit/`: Hexit (`hex.js` is the honeycomb geometry and board shapes, `rules.js` holds the rules, `levels.js` builds the boards backwards, `draw.js` draws the tiles, `game.js` is the screen)
- `games/gem-swap/`: Gem Swap (`engine.js` has the rules: matches, power-ups, combos, falling gems and everything in the way; `levels.js` builds the levels and `bot.js` is the practice player that sets their moves; `art.js` draws the gems and power-ups and `scenes.js` the places behind the board; `game.js` plays it all out on screen)
- `games/water-sort/`: Water Sort (`logic.js` has the rules, level generator and solver; `game.js` draws and animates the tubes)
- `games/loop-shot/`: Loop Shot (`engine.js` has the rules, stepped in ticks with no screen; `quick.js` plays the same rules a whole lap at a time, for Hint and for building levels; `level-data.js` is the pictures and levels, made by `tools/loop-shot/`, and `levels.js` reads them; `palette.js` is the twenty colours; `look.js` draws the blocks, the cannons and the colours of the room; `game.js` is the screen; `img/cannon.webp` is the cannon from sixteen sides: its light and shade, coloured in by the game, its shine, and its wheels and brass)
- `games/car-park/`: Car Park (`logic.js` has the rules, the exact solver and the puzzle maker, `seeds.js` the bank of hard and expert car parks, `worker.js` builds puzzles off the main thread, `game.js` draws the car park and handles dragging)
- `games/crossword/`: Crossword (`puzzles.js` is the grids and clues, written by `tools/crossword/build.mjs`; `logic.js` numbers a grid and works out where to go next; `game.js` is the board, the clues and the keyboard)
- `games/sudoku/`: Sudoku (`logic.js` makes and grades puzzles; `game.js` is the board)
- `games/nonogram/`: Nonogram (`logic.js` has the rules, the line-by-line solver, the hints and the puzzle maker; `pictures.js` draws the pictures, including the hand-drawn 10×10 icons; `game.js` is the board)
- `games/minesweeper/`: Minesweeper (`logic.js` makes no-guess boards and solves them; `game.js` draws the board and handles touch)
- `games/star-swarm/`: Star Swarm (`engine.js` is the whole game as plain numbers, stepped 60 times a second: flight scripts, the formation, attacks, the tractor beam, scoring; `sprites.js` is the pixel art and the arcade font; `game.js` draws it and handles the controls)
- `games/snake/`: Snake (`engine.js` has the rules: steps, turns, apples, stars, walls and wrapping; `game.js` draws the snake sliding from cell to cell and handles swipes and keys)
- `games/ithaca/`: Ithaca (`sandbox.js` handles trust, possessions and shared interactions, `world.js` has the rules of the story, with no screen: who saw what, who knows you, who is dead, and the endings; `story.js` has the scenes and choices of the poem, book by book, and which of them are Homer’s; `sim.js` is everything moving about in it: walking, the crowd, the arrows and the fight; `island.js` lays out the island, what you can bump into and where everyone sits; `people.js` builds the people from a few shared shapes and poses them; `skies.js` sets the light and sky for each hour; `textures.js` paints the grainy picture for every surface when the game loads; `gl.js` is a small WebGL 2 renderer: those pictures, sun shadows, firelight, fog, clouds, stars and sea; `sound.js` makes the sounds; `music.js` has the tunes and the two flutes that play them; `game.js` is the camera, controls and panels)
- `games/honey-run/`: Honey Run (`engine.js` has the rules and lays the line; `gl.js` is a small WebGL renderer: flat and smooth shading, light worked out for each pixel with a rim and a glint, fog, a world that bends away, shadows, soft glows; `models.js` builds the cub, wagons, coins and power-ups, `world.js` the countryside, its seasons and the stretches beside the line, built chunk by chunk in `chunk-worker.js`; `game.js` is the camera, controls, shop and goals)
- `games/prism-break/`: Prism Break (`engine.js` is the physics and the rules; `levels.js` the fifty maps and the ones built after; `bot.js` the practice player, which also plays behind the title; `art.js` paints the bricks, capsules and backdrops; `game.js` is the screen)
- `games/new-in-town/`: New in Town (`data.js` lists everything in the town: places, careers, courses, homes, shops, shares, businesses, fish, dreams, trophies and ribbons; `events.js` is the cards that turn up; `engine.js` has the rules of a life, with no screen: time, money, skills, work, study and the turn of the seasons; `living.js` adds the bigger parts: people and love and children, property, a business, fishing; `vice.js` adds the low road: crime, vice, Sal's crew and the law; `inside.js` is prison; `feuds.js` exes and enemies; `pier.js` blackjack, the gull races and the lotto; `fame.js` followers and royalties; `town.js` the economy, the Gazette, the allotment and the curio shop; `legacy.js` gifts to the town, sidelines and the obituary; `kin.js` brothers, sisters and grandchildren; the newer parts each live in a file of their own, listed in `mods.js` (their rules) and `ui-mods.js` (their screens), and plug into the rules through the hooks described at the top of `engine.js`: `hill.js` the plain things to do up the hill, `folk.js` (with `folk-cast.js` and `folk-tales.js`) the townsfolk, `clubs.js` clubs and reading, `coast.js` the coast and the Merrow, `motor.js` driving and the garage, `market.js` the farm and the market, `soul.js` traits, church and the mind, `careers.js` (with `careers-tales.js`) the story of each career, `chapters.js` chapters, old age and the will, `flutter.js` the gambling habit, `wants.js` (with `wants-lib.js`, `wants-partner.js` and `wants-family.js`) what your people want, `heists.js` the low road's plans, the detective and the rival crew, `annals.js` the town's elections and history (drawn on the map as it happens), `midlife.js` the middle years, `gaol2.js` (with `gaol2-tales.js`) life inside, `comfort.js` living well and the yacht, `proceeds.js` what crime money and blaming Sal cost later, `firm.js` (with `firm-lib.js` and `firm-tales.js`) running a business, `moor.js` (with `moor-tales.js`) Starling Moor, `away.js` (with `away-lib.js` and `away-tales.js`) holidays and going away, `street.js` (with `street-lib.js`, `street-cards.js` and `street-tales.js`) the house, the garden and the street; `mini.js` is the fourteen games played at work, and `minilogic.js` makes their puzzles and marks them, and the newer parts' games are in their own `-games.js` files; `art.js` draws the map and the faces; `game.js` is the screen)
- `games/haywire/`: Haywire (`world.js` is the yard as columns of solid slabs, and answers what a ray hits, where a body can stand and how to walk from one place to another; `map.js` lays Foundry Yard out by hand; `line.js` does the same for the Long Works, whose five arenas are deathmatch maps; `front.js` builds the Iron Front, the map for Advance, from parts: houses, trenches, shell holes, hills and walls; `engine.js` has the rules of a match, with no screen: moving, the guns, grenades, scoring; `bots.js` is how the bots think (in Advance, robots heading for the same objective share one worked-out map of the way there, rather than each searching); `extras.js` adds gadgets, streaks, Hold and Last Stand to the rules; `gl.js` is a small WebGL 2 renderer and `shaders.js` the programs it runs; `surfaces.js` paints every material (brick, rust, sandbags) when the game loads; `mood.js` is the light and weather of each place; `mesh.js` turns the map into triangles and works out the soft light on it, and `dress.js` decides what each plain block really is, a container or a tree; `guns.js` builds the weapons and `models.js` the robots; `robots.js` poses and draws them, `hands.js` is your own hands and what they hold, `swing.js` the sweep of a blade; `fx.js` is tracers, sparks, smoke and the pieces of a scrapped robot; `synth.js` works out every sound, in `synth-worker.js` so that nothing waits for it, and `sound.js` plays them; `hud.js` is everything drawn over the match, `menu.js` the menu and the cards, `state.js` what they all share; `game.js` ties it together: mouse and keys, the camera, and what each thing that happens looks and sounds like)
- `games/first-chair/`: First Chair (`resorts/` holds each mountain in one small file; `data.js` unpacks it; `mountain.js` turns it into ground, trails, trees and lifts; `engine.js` is the skiing, `jobs.js` the jobs, `season.js` the skis, ranks and hours, `day.js` a ski day, `work.js` what the jobs look like, stepped 120 times a second, with the races and the practice skier; `goals.js` makes each mountain's list of things to do; `cinema.js` is the cameras for watching a trick again; `ragdoll.js` is the body when you fall, and what breaks, and `wipeout.js` draws it, the X-ray and the skeleton chart; `gl.js` is the WebGL 2 renderer, `shaders.js` its paint and `shade.js` the shadows of the mountains and the tracks in the snow; `woods.js` grows the trees; `furnish.js` works out where the snow guns, huts and fences go and `resort.js` builds them; `mini.js` is the corner map; `pictures/` are portraits for the home screen, taken by `tools/first-chair/pictures.mjs`; `models.js` the skier, lifts and lodges; `map.js` the trail map; `usa.js` the country; `weather.js` and `sound.js` as named; `game.js` is the screen and the controls)
- `shared/`: sound, haptics, saving and offline support used by every game (`arcade.js`), plus the screen frame, pop-up cards and confetti used by the newer games (`screen.css`, `ui.js`)
- `sw.js`: the offline file list. Regenerate it after any change with `node tools/build-sw.mjs`
- `tools/`: the local server, the tests for each game, the makers of Loop Shot's pictures, levels and cannon (`tools/loop-shot/`), the crossword's clues, grids and the scripts that put them together (`tools/crossword/`), and the icon maker (`tools/make-icons.ps1`)
