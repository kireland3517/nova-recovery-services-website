# NOVA Website Questions Form: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A tested Tally form, ready for Katie to send to Kristina.

**Architecture:** One Tally form built through Tally's Claude connector. No code and no branching.

**Tech Stack:** Tally (free plan), Tally Claude connector.

**Spec:** [nova-form-design.md](nova-form-design.md)

## Global Constraints
- All titles, questions, options, help text and screen text are copied word for word from the spec.
- Questions 1 to 7 are required. Question 8 is optional.
- One question per page, progress bar on, no branching, no file uploads.
- Free plan only.
- Claude does not create the account, enter passwords, or message Kristina.

## Review Focus
1. She opens it on a phone: long options wrap and stay tappable.
2. She checks every box in question 2, or "Not sure yet" plus others: it still submits.
3. She skips question 8: it still submits.
4. She goes back a page: earlier answers are still there.
5. She submits: Katie gets the email and can read every answer, including all checked boxes.

## Task 1: Connect Tally (Katie)
- [ ] Create or sign in to a free Tally account.
- [ ] Connect the Tally connector in Claude.

## Task 2: Build the form
**Produces:** a draft form for Katie to preview.
- [ ] Create the form with the title, welcome screen and Start button.
- [ ] Add questions 1 to 8. Questions 1 and 3 to 7 are single choice, 2 is checkboxes, 8 is long text.
- [ ] Add the thank-you screen.
- [ ] Set page breaks and the progress bar.
- [ ] Turn on self email notifications (Katie does this in Tally if the connector can't).
- [ ] Read the form back and compare every line with the spec.

## Task 3: Test and publish
**Consumes:** the draft from Task 2.
- [ ] Katie approves the preview.
- [ ] Katie approves publishing, which creates a link anyone with it can open.
- [ ] Publish.
- [ ] Submit a test on a phone width covering Review Focus 1 to 4.
- [ ] Katie confirms the notification arrived (Review Focus 5).
- [ ] Delete the test response, after Katie says yes.

## Task 4: Hand off
- [ ] Give Katie the link and a short draft message for Kristina's personal email. Katie sends it.
