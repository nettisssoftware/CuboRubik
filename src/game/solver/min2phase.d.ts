declare module "min2phase.js" {
  const min2phase: {
    initFull: () => void;
    solve: (facelets: string) => string;
  };
  export default min2phase;
}
