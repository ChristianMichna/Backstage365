/** True while a modal dialog is open: the keys then belong to it, not to the canvas or the layout. The column list of a card is none, the plan stays usable. */
export function dialogOpen(): boolean {
    return document.querySelector("dialog[open]") !== null;
}

/** True while a menu (the File menu, the canvas menu, the dock overflow menu) is open: the keys then belong to the menu. */
export function menuOpen(): boolean {
    return document.querySelector("[role=menu]") !== null;
}
