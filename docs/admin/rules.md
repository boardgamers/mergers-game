# Acquire — Rules

## Quick summary

- **Goal:** finish with the most money.
- **Your turn:** place a tile, buy up to 3 shares in chains on the board, draw back up.
- **Chains** are founded by joining loose tiles, and grow as tiles are added. A chain of 11 or more tiles is safe.
- **Mergers:** when a tile joins two or more chains, the largest takes over the rest. The two biggest shareholders of each chain taken over collect bonuses, and everyone holding its shares sells, trades or keeps them.
- **The end:** once a chain reaches 41 tiles or every chain is safe, a player may announce the end. Bonuses are paid, all shares are sold, and the richest player wins.

Games can change these rules with [house rules](#house-rules), a different [rule edition](#rule-editions) or a different [board size](#board-sizes). The game's setup shows which are in use.

## Standard rules

### The board and the chains

The board has 108 squares in 12 columns (1–12) and 9 rows (A–I). Each square has exactly one tile, named after it: tile **5C** can only go on square 5C.

There are 7 hotel chains, in three price tiers:

- **Minor:** Tower, Luxor
- **Medium:** Worldwide, American, Festival
- **Major:** Imperial, Continental

Each chain has 25 shares. Everyone starts with $6,000 and a hand of 6 tiles. Before the game, each player places one tile from the pool; the lowest tile (by number, then letter) goes first, and play continues in seat order.

A chain of 11 or more tiles is **safe**: it can never be taken over.

### Your turn

1. **Place one tile** from your hand.
2. **Buy up to 3 shares**, in any chains on the board (optional).
3. **Draw** back up to 6 tiles.

#### What a tile does

- **Next to nothing:** it stays on the board as a loose tile.
- **Next to loose tiles only:** it founds a new chain. You pick any chain not on the board, and you get one free share of it. The chain takes in all connected loose tiles.
- **Next to one chain:** it joins that chain, along with any loose tiles it connects.
- **Next to two or more chains:** it causes a **merger** (below).

#### Tiles you can't play

- A tile that would merge two safe chains can never be played. At the end of your turn it is swapped for a new one automatically, and if you draw a dead tile it is swapped straight away.
- A tile that would found an 8th chain can't be played while all 7 chains are on the board. You keep it; it becomes playable when a chain disappears.
- If none of your tiles can be played, you skip placing and may still buy stock.

### Mergers

The **largest** chain survives and takes over the others. If chains tie for largest, the player who placed the tile chooses the survivor. Sizes are counted before the merging tile is placed.

Each chain being taken over is settled in turn, largest first (the merging player breaks ties, choosing the whole order up front):

1. **Bonuses.** The biggest shareholder gets the 1st bonus, the second biggest gets the 2nd bonus (see the price table).
   - Only one shareholder: they get both bonuses.
   - Tie for biggest: the 1st and 2nd bonuses are added together and split evenly among them; nobody else gets a bonus.
   - Tie for second: the 2nd bonus is split evenly among them.
   - Split amounts are rounded up to the next $100.
2. **Your shares.** Starting with the merging player and going round the table, everyone holding shares of that chain decides what to do with them, in any mix:
   - **Sell** them to the bank at the chain's price.
   - **Trade** them 2 for 1 for shares of the surviving chain, while the bank has some left.
   - **Keep** them. They are worth nothing unless the chain is founded again later.

Then the survivor absorbs all the tiles. The names of the chains taken over are free to be founded again.

House rules can change the settling order and the order of share decisions; see [Merger order](#merger-order).

### Buying stock

After placing, you may buy up to 3 shares in total, in one or more chains on the board. Prices depend on each chain's current size and stay fixed for the rest of your turn. You can't borrow, and you can't sell stock except in a merger or at the end.

Some games allow more shares per turn, swapping shares with the bank or selling them before buying; see [House rules](#house-rules).

### Price table

Find a chain's size in the column for its tier.

| Tower, Luxor | Worldwide, American, Festival | Imperial, Continental | Share price | 1st bonus | 2nd bonus |
| --- | --- | --- | --- | --- | --- |
| 2 | — | — | $200 | $2,000 | $1,000 |
| 3 | 2 | — | $300 | $3,000 | $1,500 |
| 4 | 3 | 2 | $400 | $4,000 | $2,000 |
| 5 | 4 | 3 | $500 | $5,000 | $2,500 |
| 6–10 | 5 | 4 | $600 | $6,000 | $3,000 |
| 11–20 | 6–10 | 5 | $700 | $7,000 | $3,500 |
| 21–30 | 11–20 | 6–10 | $800 | $8,000 | $4,000 |
| 31–40 | 21–30 | 11–20 | $900 | $9,000 | $4,500 |
| 41+ | 31–40 | 21–30 | $1,000 | $10,000 | $5,000 |
| — | 41+ | 31–40 | $1,100 | $11,000 | $5,500 |
| — | — | 41+ | $1,200 | $12,000 | $6,000 |

The game shows the table for the game's rules under **Price table**, with each chain marked in its current row.

### Ending the game

On your turn you may **announce the end** once either of these is true:

- a chain has 41 or more tiles, or
- every chain on the board is safe.

You can announce before placing your tile or while buying. Announcing is optional; you finish your turn, then the game ends. The game also ends by itself if a whole round goes by with nobody placing a tile.

**Final scoring:** bonuses are paid for every chain on the board, then everyone sells all their shares in those chains at current prices. Shares of chains not on the board are worthless. The most money wins; ties share the win.

### Two players

With two players, the bank also acts as a shareholder whenever bonuses are paid. For each chain being settled, a tile is drawn from the pool: the bank holds as many shares as the tile's column number (9F means 9 shares). Bonuses the bank wins aren't paid to anyone. After the merger, these bank tiles are placed on the board; one that would cause a merger triggers it, one that would found a chain stays loose, and one that can't be played is removed. At the end, a tile is drawn for each chain in the same way.

Two players can instead choose **Four hands**: each player controls two seats in a normal four-seat game, with no bank shareholder, and the player with the single richest seat wins.

## What you can see

Your tiles are private. By default, each player's cash and shares are private too; the game log is public (unless the game uses a limited game log, below), so a careful player can work them out. The game's creator can make more visible:

- **Cash only:** everyone's exact cash is shown.
- **Cash and total share count:** everyone's exact cash and how many shares they hold in total are shown, but not which chains they are in.
- **Everything (public holdings):** everyone's cash and shares are shown, along with an estimated net worth.

Everything is shown after a settled finish. Early-drop cancellation preserves the configured visibility instead.

### Limited game log

Much of Acquire is remembering who bought what. If the game uses **Limited game log**, the log only shows the current turn and the full round of turns before it: one turn for each seat, so you always see what every other player did since your last turn. Everyone, including spectators, sees the same part of the log. A merger in progress is always shown in full. The full log opens up after a settled finish; early-drop cancellation keeps the limited window.

Because replaying the game would show the full history, replay is only available after a settled finish when this setting is on, not after early-drop cancellation.

## House rules

All of these are off by default; the game's creator turns them on at setup.

### Two tiles per turn

Each player places two tiles every turn. The number of tiles in hand is a separate option, so you can combine two tiles per turn with any hand size. (Two-tile games started before that option existed use hands of 8.)

Place your first tile and settle anything it causes, including a full merger with everyone's sell, trade or keep decisions, before placing your second. After both tiles, buy shares up to the game’s per-turn limit (3 by default) at the prices on the board, then draw back up to your hand size.

You may found only one chain per turn, and your second tile can't cause a merger involving the chain your first tile founded. Otherwise each tile follows the usual rules: you can merge and then found a chain, found a chain and then merge two other chains, or cause two mergers, one with each tile. Example: your first tile founds Worldwide, so your second tile can merge Luxor into Tower or grow Worldwide, but it can't found another chain or cause a merger involving Worldwide.

You must play a second tile if any tile in your hand is legal after the first. If none is, go straight to buying. A tile that becomes dead during your turn, for example because your first tile made a chain safe, can't be your second tile; it's swapped out when you draw at the end of the turn, like any other dead tile in your hand.

You can announce the end of the game before your first tile, between your two tiles, or while buying, as long as an end condition holds at that moment.

Two-tile games started before this rule was relaxed keep the earlier limit: a turn can't both found a chain and cause a merger, in either order (mergers caused by the bank's tiles don't count).

In a two-player game, the bank's tiles are placed right after the merger that drew them, so between your two tiles if your first tile caused it. If a player leaves, the game places their first two legal tiles for them.

### Tiles in hand

Each hand holds **6** (standard), **8**, **10** or **12** tiles, with or without two tiles per turn.

### Shares per turn

You may buy up to **3** (standard), **4** or **5** shares in total per turn, across all
chains, even when playing two tiles. Founding gifts and shares received during mergers do
not count. Cash and bank stock still limit what you can buy.

### Stock swap

After your tile and any mergers are fully resolved, you may exchange shares with the bank
**one for one**, before buying. Both chains must be on the board. Give shares you own and
take the same number from the bank, paying the current price difference or receiving cash
if the new shares are cheaper. You must afford the payment, and the bank must have enough
stock.

For example, two Tower shares at $300 each exchanged for two Continental shares at $700
each cost $800. Reversing that exchange pays you $800.

The setting is **Off** (default), **3**, **5**, **7** or **Unlimited** shares per turn.
The allowance is shared across exchanges: giving three shares and receiving three uses
three of the allowance. You can still buy up to the game’s shares-per-turn limit
afterward; the two allowances are independent. Swaps can be undone until you finish buying.

### Stock sale

After your tile and any mergers are fully resolved, you may sell shares you own back to the
bank at the current price, before buying. Only chains on the board can be sold. You may
sell from several chains, and spend the money on that turn's purchases. Sales can be undone
until you finish buying.

### Third bonus

The third-largest shareholder also gets a bonus of 2.5× the share price, rounded to the
nearest $100 ($200 pays $500, $300 pays $800). An only shareholder still gets just the 1st
and 2nd bonuses, and with only two shareholders nobody gets the third. Tied shareholders
split every bonus their places cover: a tie for biggest splits the 1st and 2nd bonuses and
the next shareholder gets the third; a tie for second splits the 2nd and 3rd; a tie for
third splits the 3rd. Not available with the 2016 edition, which has its own three bonuses.

### Merger order

- **Merging player chooses the order:** the merging player picks the order of all the chains being taken over, whatever their sizes, instead of largest first.
- **Largest holding first:** shareholders decide what to do with their shares in order of how many shares of that chain they hold, largest first; equal holdings go round the table from the merging player. Everyone can see that order, so it shows how the holders rank.

### Ending sooner

- **End automatically:** the game ends at the end of the turn in which an end condition is first met, with no announcement.
- **Chain size that ends the game:** 31 tiles instead of 41, on the classic board, for a shorter game. On the large board, 41 or 31 instead of 51. Safe size and prices don't change.

### Team play

With 4 players, seats 1 and 3 play against seats 2 and 4. Each team's money is added together at the end.

## Rule editions

The **Rules** setting picks the 1976 rules (the default, described above) or one of three published variants. Each
changes only what is listed here. Setup options an edition replaces are ignored, and the log says so.

### Lloyd's rules

- Nobody may track stock on paper: everyone's holdings stay hidden, other players' purchases
  show only as "bought stock", and the bank's stock shows only as "3+" until fewer remain.
  Everything is revealed after a settled finish, not an early-drop cancellation.
- If you can't afford the shares you want, you may pay part of the price with shares of
  one other chain, at its current price, handing over only as many as you need. Any change
  comes back in cash.
- Founding a chain whose shares are all held pays you its share price in cash instead.
- A tile that would merge two safe chains is turned face down on its square and replaced.
- In a merger you may only keep or sell defunct stock, never trade it. The largest holder decides first.
- Nobody announces the end: the game ends when the tiles run out.
- Turn-order tiles go back into the pile instead of onto the board.
- Visibility settings, stock swaps, stock sales and ending automatically don't apply.

### 2016 edition

- A 10×10 board (100 tiles, 1A to 10J). Chains are safe at 10 tiles; the game can end when
  a chain reaches 38. Board size and the chain size that ends the game don't apply.
- 24 shares of each chain.
- Mergers pay three bonuses. A tie for first shares the first and second bonuses, and the
  next holder gets the third. A sole holder gets the first and third bonuses. With only two
  holders, the third bonus isn't paid.
- Prices follow their own table:

| Tower, Luxor | Worldwide, American, Festival | Imperial, Continental | Share price | 1st bonus | 2nd bonus | 3rd bonus |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | — | — | $200 | $2,000 | $1,500 | $1,000 |
| 3 | 2 | — | $300 | $3,000 | $2,300 | $1,500 |
| 4 | 3 | 2 | $400 | $4,000 | $3,000 | $2,000 |
| 5 | 4 | 3 | $500 | $5,000 | $3,800 | $2,500 |
| 6–7 | 5 | 4 | $600 | $6,000 | $4,500 | $3,000 |
| 8–17 | 6–7 | 5 | $700 | $7,000 | $5,300 | $3,500 |
| 18–27 | 8–17 | 6–7 | $800 | $8,000 | $6,000 | $4,000 |
| 28–37 | 18–27 | 8–17 | $900 | $9,000 | $6,800 | $4,500 |
| 38+ | 28–37 | 18–27 | $1,000 | $10,000 | $7,500 | $5,000 |
| — | 38+ | 28–37 | $1,100 | $11,000 | $8,300 | $5,500 |
| — | — | 38+ | $1,200 | $12,000 | $9,000 | $6,000 |

### 1962 edition

- Every chain costs the same: the Tower and Luxor column of the price table.
- Chains have different numbers of shares: Continental 22, Tower 24, Luxor 26, American 29,
  Worldwide 31, Imperial 33, Festival 35. At the start, 60 shares are dealt out secretly and evenly.
- You keep your turn-order tile; the earliest letter goes first.
- Buy one share per turn. Founders get no free share. The shares-per-turn setting doesn't apply.
- Unplayable tiles stay in your hand.
- The game ends by itself at the end of the turn when an end condition is met.

## Board sizes

The **Board size** setting changes the board and the chain sizes that depend on it. Share
counts don't change, and neither do prices, except that on the large board chains of 51 or
more tiles cost $100 more than at 41–50 ($1,100, $1,200 or $1,300 by tier), with bonuses to
match.

| Board | Squares | Safe at | Game can end at | Suits |
| --- | --- | --- | --- | --- |
| Classic (default) | 12×9 (108) | 11 tiles | 41 tiles | any game |
| Small | 10×8 (80) | 9 tiles | 31 tiles | quicker games |
| Large | 14×10 (140) | 13 tiles | 51 tiles (or 41 or 31) | five or six players |

The 2016 edition always uses its own 10×10 board.

## Setup options

| Option | Choices | Rules |
| --- | --- | --- |
| Rules | 1976 (default), Lloyd's, 2016, 1962 | [Rule editions](#rule-editions) |
| Board size | Classic (default), small, large | [Board sizes](#board-sizes) |
| What players see of each other's cash and stock | Private (default), cash only, cash and total share count, everything | [What you can see](#what-you-can-see) |
| Limited game log | Off / on | [Limited game log](#limited-game-log) |
| Two tiles per turn | Off / on | [Two tiles per turn](#two-tiles-per-turn) |
| Tiles in hand | 6 (default), 8, 10, 12 | [Tiles in hand](#tiles-in-hand) |
| Shares per turn | 3 (default), 4, 5 | [Shares per turn](#shares-per-turn) |
| Stock swap | Off (default), 3, 5, 7, Unlimited | [Stock swap](#stock-swap) |
| Stock sale | Off / on | [Stock sale](#stock-sale) |
| Merging player chooses the order defunct chains are settled | Off / on | [Merger order](#merger-order) |
| Merger stock decisions | Turn order (default), largest holding first | [Merger order](#merger-order) |
| End automatically when an end condition is met | Off / on | [Ending sooner](#ending-sooner) |
| Chain size that ends the game | 41 (default), 31; on the large board 51 (default), 41 or 31 | [Ending sooner](#ending-sooner), [Board sizes](#board-sizes) |
| Tertiary share rewards | Off / on | [Third bonus](#third-bonus) |
| Team play | Off / on (4 players only) | [Team play](#team-play) |
| Two-player mode | Bank as third shareholder (default), four hands (2 players only) | [Two players](#two-players) |

Options that don't fit the number of players are ignored, and the log says so.

## Bots and players who leave

Bot seats play by the same rules and decide only from what a player in their seat can see:
never other players' tiles, hidden holdings or the tiles still to be drawn. With a limited log,
bots remember earlier trades the way a player might, some better than others, and big trades
stick longer.

If a player leaves during setup or the first round of turns, the game is cancelled immediately: there is no final scoring, forfeit win or automatic play for the departed seat. After the first round, the game plays on for them with safe defaults: it places their first playable tile, holds their stock in mergers, buys nothing and never announces the end. They are ranked below every player who stayed. When only one player is left, the game ends at once.
