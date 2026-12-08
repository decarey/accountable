# Intent: the Accountable MVP

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Proposed outcome

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. This first version, the MVP, is a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

### Five sections

- **Dashboard**, the landing page: how sales are going at a glance. Deals won and revenue won month by month, the open pipeline and its expected revenue (each deal's value times its probability of close), a sales funnel showing how much value reaches each stage, recent activity, and the follow-ups that are coming up or overdue. It should be visually stunning, with at least a line chart, a bar chart and a visual of the pipeline. Which figures each one shows, and how, is the designer's call.
- **Organizations**: the companies we do business with. Open one to see its contacts and deals.
- **Contacts**: the people we deal with, including leads and customers, with a filter by status. Open one to see their organization and a timeline of everything that has happened with them.
- **Deals**: the potential sales, with each one's stage, value and close date. Open one to see its details and its timeline. A deal still open more than 7 days after its expected close date is late, and stands out in the table and on its pipeline card.
- **Pipeline**: the open deals as cards on a board, one column per open stage (New, Qualified, Proposal, Negotiation). Drag a card to another column to change the deal's stage, or within a column to change its place; a card can be dropped anywhere in a column, and it stays where it was dropped. While a card is being dragged, Won and Lost appear as drop targets; dropping a deal on one marks it won or lost and it leaves the board (it stays in the Deals list, the dashboard figures and its timeline). A new deal can be added straight into an open column, at that stage. The board shows the total value and expected revenue of the deals on it, each column shows its own, and the figures change as soon as a card moves.

Every table has a search box, columns you can sort by clicking their headings, a way to add a new record, and edit and delete on each row. That's how we add a new deal, a new lead or a new customer. Tables stay quick and usable with thousands of records. Deleting asks first, and says what will happen to the records linked to the one being deleted.

Deleting is an archive: the record is hidden everywhere in the app but kept in the database, flagged as deleted. There is no screen to view or restore archived records in the MVP. Archiving an organization archives its contacts, deals and activities with it, and the confirmation says how many of each. Archiving a contact archives its activities; archiving a deal archives its activities too. Archived records never appear in tables, searches, the board, the dashboard or any totals.

From any contact or deal you can log an activity (a note, call or email) and give it a follow-up date, using a form right on the record's timeline where the record is already chosen. There is also a quick-add available from every screen, where you pick the contact or deal, type a line and optionally set a follow-up. A follow-up date is chosen with quick presets (such as Tomorrow, In 3 days and Next week) alongside a date picker. A follow-up shows on the dashboard as a task until it's marked done. On the dashboard, follow-ups are one list sorted by date, with overdue ones flagged in red, and each can be marked done or opened in one click. Activities can be edited and deleted too. When a deal moves to another stage, including Won or Lost, an entry such as "Moved from Proposal to Negotiation" appears in its timeline and in the dashboard's recent activity by itself.

### Four kinds of record

- **Organization**: a company we do business with. Name, website, industry and notes. An organization has many contacts and many deals.
- **Contact**: a person we deal with. Name, email, phone, job title, the organization they belong to, and a status (lead, qualified or customer). A lead is a contact with the lead status, so there's no separate list of leads.
- **Deal**: a potential sale. Name, the organization and the main contact it is with, its stage (New, Qualified, Proposal, Negotiation, Won or Lost), its value in US dollars, its probability of close, and its expected or actual close date. Each stage has a usual probability of close, and a deal takes its new stage's probability when it moves; a probability set by hand is kept until the stage changes. The usual probabilities are deliberately cautious: New 5%, Qualified 10%, Proposal 25%, Negotiation 40%, Won 100% and Lost 0%, fixed for the MVP. An open deal is late once it is more than 7 days past its expected close date.
- **Activity**: something that happened, or needs to happen, with a contact or deal. Type (note, call or email), the contact or deal it relates to, a description and when it happened, and optionally a follow-up date and whether it's done.

### Sample data

Accountable comes with realistic sample data, so every screen looks alive the first time it starts: organizations across several industries, contacts at every status, deals at every stage (including deals won and lost over the past months, deals expected to close in the months ahead and a few running late), and activities with some follow-ups due soon and some overdue.

### Data rules

- **Required fields** are kept to a minimum so entering a record is quick. Organization: name. Contact: name. Deal: name, organization, stage and value. Activity: type and description. Everything else is optional.
- **Validation** shows a clear message beside the field. Hard checks stop the save: an email must look like an email, a deal value can't be negative, and a probability is between 0 and 100. Soft warnings don't stop it: for example, a new open deal with a close date already in the past. They say so and let you save anyway.
- **Duplicates** are blocked when exact: a second contact with the same email (ignoring case), or a second organization with the same name (ignoring case), is refused with a message linking to the existing record. A contact with no email is never blocked. Archived records don't count, so you can re-create something you deleted.

### Getting around

- **First run**: Accountable opens on the dashboard, full of sample data. A short welcome banner says it's sample data and how to reset it or start fresh. It can be dismissed, and stays dismissed after a refresh and a restart.
- **Search**: besides each table's own search box, there is a global search available from every screen. It finds organizations, contacts and deals together and jumps to the record you pick.
- **Keyboard**: the basics work everywhere (Enter submits a form, Escape closes a dialog, everything can be reached with Tab), plus shortcuts to open the quick-add and the global search.
- **Empty screens**: a contact with no activity, a table with no matches or a board column with no deals each say something short and friendly, in the brand's tone, with a button for the obvious next step, such as "Log the first call".

### Look and feel

The look follows Accountable's brand guidelines, which take priority over any general design guidance. Being distinctive means all three of these together: the brand's fonts, colours and tone recognisable on every screen; charts and pipeline visuals that carry real personality; and subtle motion and detail, such as polished transitions, hover states and small interactions, that make it feel alive without slowing anything down. The MVP is light mode, designed for a laptop or desktop screen.

## Affected users and systems

- One salesperson, using Accountable on their own computer every day. The rest of the sales team joins later. For now the project is a learning and portfolio piece, so there is no real customer data to migrate: the sample data is the data, and entering records by hand is how new ones arrive.
- No other systems are involved yet.

## Purpose and priorities

Accountable is a vehicle for mastering AI-assisted development as much as it is a product. So the process matters alongside the app: a clear written intent, tests that mean something, and verification in a real browser, all of which a human can follow.

The workflow that must feel effortless every day is logging a call, note or email on a contact or deal and setting a follow-up, in a few seconds and with as few clicks as possible. Where there's a trade-off between polish and that loop, the loop wins.

The MVP would be a failure, even if every criterion below passed, if any of these were true:

- It looks generic or templated, rather than sharp and distinctive.
- It's clunky: too many clicks, awkward forms, slow tables, or screens that don't flow into one another.
- The code or architecture is hard for a person to read, follow and maintain.
- Adding users or ERP later would mean rewriting what's been built.

## Direction

The MVP is the foundation of a Business OS, and the next step after it is multi-user: sign-in, ownership and permissions, and a record of who did what. So the MVP's data model should not get in its way. Every record carries created and updated times and an owner, which is a single default user for now, with no sign-in or user interface for it. Deletes are archives for the same reason: nothing is lost, and an audit trail can be built on top later.

## Constraints

- The technology in `docs/TECH_STACK.md`.
- It runs locally with one documented command that works on Mac, Linux and Windows, and needs no internet connection to use.
- Every change is kept: it's still there after a browser refresh, and every time the app starts it shows every change made before.
- One documented command resets the data to the sample data, to start again from scratch. Because it throws away everything added, it first says what it is about to delete and waits for a yes, then saves a timestamped backup copy of the existing database and says where it put it. An option such as `--yes` skips the question so the tests and scripts can run it unattended.
- Not in the MVP: sign-in, user accounts or several users; a dark mode or a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data; a screen to view or restore archived records.

## Success criteria

1. Someone non-technical can start Accountable with the one documented command, open it in a browser and land on the dashboard, with sample data on every screen.
2. Organizations, contacts (leads, qualified contacts and customers) and deals can each be added, found by searching, sorted, edited and deleted from their tables, and every change is still there after a refresh and after a restart. Deleting asks first, says how many linked records go with it, and then hides the record and those linked to it everywhere, while keeping them in the database. The reset command asks first, backs up the existing data, then brings back the sample data and clears anything archived. Bad input is caught with clear messages, and an exact duplicate contact or organization is refused. With a few thousand records loaded, searching, sorting and moving between pages of a table still feel instant.
3. Contacts can be filtered by status, and each record's page shows the records it's linked to.
4. Dragging a deal to another column on the pipeline changes its stage and its probability of close, and the deals list shows both. A card dropped anywhere in a column, including higher or lower in its own column, stays there after a refresh. The board's and the columns' totals and expected revenue change as soon as the card moves. Dropping a deal on Won or Lost marks it so and takes it off the board, and the dashboard reflects it. A deal added in a column starts at that stage, and late deals (more than 7 days past their close date) stand out.
5. An activity or follow-up logged on a contact or deal appears in its timeline, newest first, and so does an entry for each change of stage. Follow-ups show on the dashboard as upcoming or overdue until they're marked done.
6. The dashboard's figures match the data, and they reflect a deal marked won or a new follow-up.
7. Every screen is sharp, modern and professional, and follows the brand. The dashboard is visually stunning, with a line chart, a bar chart and a visual of the pipeline.
8. It's a sound base for multi-user: every record has created and updated times and an owner, and deleted records are kept and flagged rather than erased, so sign-in and an audit trail can be added without reworking the data.
9. Logging a call, note or email with a follow-up takes a few seconds, either inline on any contact or deal or from the quick-add on any screen, without leaving the page. Moving around the app feels responsive and the screens flow naturally into one another, with no clunky steps. Global search finds a record from any screen, and the quick-add and search each have a keyboard shortcut. Every empty screen offers a sensible next step. The code is organised so that someone new can find where things live and follow how a request travels from the screen to the database.
10. Before it's called done, someone has used it end to end in a real browser, the way a salesperson would: every section and every action above, each screen checked by eye, with no errors in the browser's console. Passing tests is necessary, but it isn't enough.

## Open questions

- Sign-in, several people sharing the same data, and a record of who did what are for a later intent.
- Making Accountable available to people beyond the computer it runs on is for later too.
