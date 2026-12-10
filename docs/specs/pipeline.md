# Spec: Pipeline

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

The open deals as cards on a board, one column per open stage.

```mermaid
flowchart TB
  totals["Board: $184,000 · Expected: $31,200 · 15 deals · Add deal"]
  subgraph Board
    direction LR
    subgraph New["New (4)<br/>$42,000 / exp $2,100"]
      direction TB
      n1["Acme renewal<br/>$12,000 · 5% · 12 Jan"] ~~~ n2["Orbit rollout<br/>$9,500 · 5% · 3 Dec · LATE"] ~~~ n3["+ Add deal"]
    end
    subgraph Qualified["Qualified (4)"]
      direction TB
      q1["Nimbus pilot<br/>$20,000 · 10%"] ~~~ q2["+ Add deal"]
    end
    subgraph Proposal["Proposal (4)"]
      direction TB
      p1["..."] ~~~ p2["+ Add deal"]
    end
    subgraph Negotiation["Negotiation (3)"]
      direction TB
      g1["..."] ~~~ g2["+ Add deal"]
    end
  end
  subgraph Zones["Shown only while dragging"]
    direction LR
    won["Drop here: Won"] ~~~ lost["Drop here: Lost"]
  end
  totals ~~~ Board ~~~ Zones
```

Moving a card:

```mermaid
sequenceDiagram
  actor U as Salesperson
  participant UI as Board (dnd-kit)
  participant Cache as Query cache
  participant API as POST /deals/id/move
  participant DB as Database
  U->>UI: drag card, drop in Proposal before card 31
  UI->>Cache: optimistic update, recompute column and board totals
  UI-->>U: card settles, figures change at once
  UI->>API: stage Proposal, before_id 31
  API->>DB: set stage, probability 25, position between neighbours
  API->>DB: insert deal_stage_history row
  API->>DB: insert activity kind stage_change "Moved from Qualified to Proposal"
  DB-->>API: ok
  API-->>UI: fresh /pipeline response
  alt save fails
    UI->>Cache: roll back to the previous board
    UI-->>U: toast "Couldn't move that deal. Try again."
  else saved
    UI->>Cache: replace with the server's board
  end
```

`P8` Dropping on Won or Lost uses the same call with that stage and no `before_id`; the deal then leaves the open board. It stays in the Deals list, the dashboard figures and its timeline.

A deal's life as a state machine:

```mermaid
stateDiagram-v2
  [*] --> New: created (or created in a column)
  state "Open stages" as Open {
    [*] --> New
    New --> Qualified
    Qualified --> Proposal
    Proposal --> Negotiation
  }
  Open --> Open: drag to any other open column, probability follows the stage
  Open --> Won: drop on Won, or stepper
  Open --> Lost: drop on Lost, or stepper
  Won --> Open: back from the deal page or edit form, placed last
  Lost --> Open: back from the deal page or edit form, placed last
  note right of Open
    Late means open and more than 7 days past the close date
  end note
```
- `P1` Four columns (New, Qualified, Proposal, Negotiation), each headed by its name, deal count, total value and expected revenue. A totals strip above the board shows the whole board. Column and board figures are sums of the cards' own rounded figures, so they agree to the cent.
- `P2` A card shows the deal name, organization, value, probability, close date, and a Raspberry "Late" marker when late. Click opens the deal; the drag handle is the whole card with a 5px movement threshold so a click still works.
- `P3` Drag between and within columns with a visible drop position; a card can be dropped anywhere in a column and stays where it was dropped, after a refresh too. A pointer drag is over a column only while the pointer is inside it, so letting go between columns or outside the board changes nothing. Dropping saves the stage and position and updates the figures immediately (optimistic), rolling back with a toast if the save fails. A move within the same column changes only the position: no history, no timeline entry, no change of probability.
- `P4` While dragging, two drop zones, **Won** and **Lost**, slide in below the board and stick to the bottom of the window. Dropping on one closes the deal with that stage; the card animates away. The toast offers Undo for 8 seconds, which moves the deal back to its old stage and place (or last in that column if its neighbour has moved); the probability returns to that stage's usual value.
- `P5` "Add deal" at the foot of each column opens the deal dialog with the stage fixed to that column; the new deal goes last.
- `P6` Empty column: "Nothing in Proposal yet." with the add button.
- `P7` Keyboard: a card can be picked up with `Space`, moved with the arrow keys, and dropped with `Space`; `Esc` puts it back, `Enter` opens the deal, and a screen reader is told where the card is.
