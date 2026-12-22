# Mountain Horse Treasure

Sage's game. Ride your horse up the Colorado mountains, open chests to find carrots and treasure, and feed your horse when it gets tired so it can keep climbing.

Open `index.html` in a browser to play.

## Controls (keyboard or the family arcade stick)

- Stick or arrow keys: ride left and right (up also jumps, down also feeds)
- Red button (Space): jump, open a chest, choose in menus
- Blue button (Z): feed a carrot, back in menus
- Bottom green/teal button (2): hold to go fast (uses a little more stamina)
- Opening: first time only, a 5 second horse ride. Then a cute chest drops in; red button opens it and the logo pops out; red button again for the menu. Add ?nointro to the address to skip (for testing).
- Start menu: Play, Race (race 3 CPU horses, pick how fast they are), Free play (explore a flower meadow and dig for treasure, no stamina), Controls
- Free play: stick up and down rides off the trail into the grass. Blue button (Z) digs up treasure.
- 4 hearts in every mode.
- White Player button (Enter): start or pause
- White Coin button (Escape): back or pause
- On an iPad: use the buttons on the screen

The Controls screen (from the start menu or the pause menu) lights up each button, counts presses, and lets you change the Jump and Feed buttons. Choices are saved in the browser.

All key handling is in `input.js` (bounce filter, held keys, menu repeat). Open `tests/input-test.html` to run its tests.

The build story is in [JOURNAL.md](JOURNAL.md).
