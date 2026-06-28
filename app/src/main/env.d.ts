// Allow importing the raw source of inpage.js as a string for injection.
declare module "*?raw" {
  const content: string;
  export default content;
}
