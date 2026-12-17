# Help develop WaveSim

I’m learning to code and have used AI to create WaveSim so far. I’d particularly welcome experienced developers who can work through a problem with me and explain the trade-offs.

## Give feedback

[Try the demo](https://richardaneale.github.io/WaveSim/) and [open an issue](https://github.com/richardaneale/WaveSim/issues/new/choose). A useful report might say “At 19.87 s in the 512-cell Surf replay, I see a slit below the wave when I rotate to face the beach.” Include a cropped screenshot, browser, operating system and saved case if relevant. Remove personal information first.

## Make a change

1. Pick an issue or describe the idea first if it changes the physics or file format.
2. Fork the repository, create a branch and open index.html locally. The browser models and recordings work without the Windows compiler.
3. Keep the change focused. Explain what you observed, what you changed and how you checked it. Include before and after images for rendering changes, or a repeatable case with units and error measurements for physics changes.
4. Open a pull request against main. Please leave unrelated generated data, timings, local runs and build files out of the diff.

Use Node 24 for these checks. No npm install is needed.

    node detailed/section-test.cjs
    node beach/interaction.cjs
    node verify.js

The last command regenerates benchmark files including machine-specific timings. For browser changes run node smoke.js and node train-smoke.js on Windows with Edge or set EDGE to the Chrome executable path. For solver work see [the wave train notes](detailed/TRAIN.md). Distinguish physical results from visual effects in reports.

Please submit only work you can share under the [project license](LICENSE) and credit any third-party material.
