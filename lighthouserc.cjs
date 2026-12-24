// Set PORT when 4173 is taken. scripts/serve.mjs reads the same variable.
const site = `http://localhost:${process.env.PORT ?? 4173}`;
const pages = ["/", "/blackjack/", "/mines/", "/higher-or-lower/", "/sudoku/", "/2048/", "/tic-tac-toe/", "/rock-paper-scissors/", "/number-guess/"];

module.exports = {
  ci: {
    collect: {
      startServerCommand: "node scripts/serve.mjs",
      startServerReadyPattern: "Serving dist",
      url: pages.map((path) => site + path),
      numberOfRuns: 3,
      settings: { chromeFlags: "--no-sandbox --headless=new" },
    },
    assert: {
      assertions: {
        "categories:performance": ["error", { minScore: 0.9 }],
        "categories:accessibility": ["error", { minScore: 1 }],
        "categories:best-practices": ["error", { minScore: 0.95 }],
        "categories:seo": ["error", { minScore: 1 }],
        "cumulative-layout-shift": ["error", { maxNumericValue: 0.05 }],
      },
    },
    upload: { target: "filesystem", outputDir: "lighthouse-report" },
  },
};
