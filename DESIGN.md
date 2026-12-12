# TempMail.Best Design

Choose a 10-minute or 1-hour lifetime, create a temporary inbox, and read mail in a native two-column window. The host secret stores the mailbox session as one record. A failed save can be retried. Polling follows panel visibility and stops at expiry. Replacing or deleting an inbox requires confirmation.

## Paper and ink

Use a solid window with a warm sidebar (#F7F6F3 or #282827), a plain reading surface (#FFFFFF or #202020), fine rules and 6 DIP corners. Follow the host theme in the same worker. The black envelope mark, unread dots, address copy icon and lifetime rule use TempMail.Best’s mail accent from `app/globals.css` (#4062E7 in light mode, #6989F2 in dark mode). The timer switches to amber below 30% and red below 15%. The notch always uses dark colors.

## Reading and copying

Keep the countdown and refresh control in the toolbar, with the website and delete action under More. Reserve 61 DIP for each sender and subject pair, including a 6 DIP unread slot that stays in place after reading. Selection is stronger than hover. The lifetime selector and New inbox stay in the footer.

The initial preview uses the latest code-bearing summary or the newest message. Previewing and copying leave mail unread. Open a row to fetch the full plain text and mark it read on success. Repeated clicks on the same pending or open message keep the request and page position.

Keep the address and latest code above the scrolling body. When reading another message, label the pinned code with its own sender above the subject. Make the whole tinted block clickable. The address and digits also support drag and drop. Additional codes scroll with the message. Long bodies are paged, and Copy message always uses the complete text.

Use a 34 DIP paper track with a mail-colored selection label and fixed borders. Keep the create and cancel keys the same size. Lock the lifetime during a request. In both confirmation dialogs, put Cancel first, name the destructive action in red and allow Escape or a backdrop click to dismiss. Expiry dismisses an outstanding confirmation.
