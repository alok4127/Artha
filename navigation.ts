// Phones scroll the content between the masthead and the dock. Desktop scrolls the window.
export function scrollToStart(){
 document.querySelector('main')?.scrollTo(0,0)
 window.scrollTo(0,0)
}
