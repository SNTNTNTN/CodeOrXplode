# Booth operator guide

You don't need to know how the code works to run the booth. Everything happens on one laptop, the "booth laptop". Players' phones connect to it over Wi-Fi. The internet is not needed once the laptop is set up.

Commands below are typed into a terminal opened in the `CodeOrXplode` folder. Press Enter after each one.

## The day before

1. Connect the laptop to the internet and run `npm ci` once. This downloads what the app needs. After this, no internet is required.
2. Pick an admin password and write it down for the booth staff.
3. Do a test start (see below) and open the address on your own phone.

## Starting the booth

1. Turn on the phone hotspot or booth router, and connect the laptop to it.
2. Start the server, replacing `your-password` with the admin password:

   ```bash
   ADMIN_PASSWORD=your-password ADMIN_SECRET=any-long-random-text npm start
   ```

3. Wait until you see `server listening`. The line `on your network: http://192.168.x.x:3000` is the address players use. Put that into the QR code poster if it changed.
4. Open that address on a phone. If the game loads, you're ready.

Keep the terminal window open all day. Closing it stops the booth.

## During the day

- The admin screen is at `/admin` on the same address. Log in with the admin password.
- The big screen shows `/spectator`, and the leaderboard is at `/leaderboard`.
- The server saves a backup of all results every five minutes on its own. You don't need to do anything.
- To hand over a prize, find the player's claim code in the admin screen and confirm it. A code can only be confirmed once.

## When something goes wrong

**A phone can't open the game.** Check that the phone is on the booth Wi-Fi, not mobile data or the venue Wi-Fi. Venue Wi-Fi often blocks phones from reaching the laptop. Use the booth hotspot.

**The venue internet is down.** Nothing to do. The booth only needs the local Wi-Fi between the phones and the laptop.

**The laptop's Wi-Fi changed or the laptop moved networks.** Stop the server (Ctrl+C) and start it again. Check the new `on your network` address and update the QR code if it is different.

**The server window was closed, crashed or the laptop restarted.** Start it again with the same command. Results, prizes and running rounds are kept. A round whose time ran out while the server was off ends as failed. Use the same `ADMIN_SECRET` so admins stay logged in.

**The data looks wrong or broken and you need to go back to a backup.**

1. Stop the server with Ctrl+C. Wait for the prompt to come back.
2. Run `npm run restore -w @codeorxplode/server`. This puts back the newest backup. The current data is saved too, so nothing is lost if you change your mind.
3. Start the server again.

To see all backups, run `npm run backup -w @codeorxplode/server -- --list`. To restore a specific one, add its path: `npm run restore -w @codeorxplode/server -- apps/server/data/backups/<file>.db`.

## End of the day

1. In the admin screen, export the statistics CSV.
2. Stop the server with Ctrl+C. It makes a final backup when it stops.
3. Copy the `apps/server/data` folder to a USB stick or cloud drive. It contains the database and all backups.

Don't delete the `apps/server/data` folder unless you really want to start from zero. For a new event day, use the event reset in the admin screen instead. It keeps the history.
