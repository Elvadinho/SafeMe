// PRESENTATION DEMO switch.
// On by default. Put VITE_DEMO=false in Frontend/.env (or in Vercel's settings) to hide
// every demo page and link. To remove the demo for good: delete the src/demo folder and
// follow "Remove the demo" in Backend/API.md.
export const DEMO_ENABLED: boolean = import.meta.env.VITE_DEMO !== 'false'
