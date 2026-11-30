# Presenter script

**Watching Grokking Happen on Modular Arithmetic**
Yusuf Badar and Prattay Dey. 5 minutes total: 3 minutes of slides, then a 2 minute live demo.

**Yusuf:** slides 1 to 4 and the live demo. **Prattay:** slides 5 to 8, then slides 9 and 10 after the demo.

## Before you start

- Open the slides: `<your-vercel-url>/slides/` (or `presentation/index.html`, or the PPTX in Google Slides).
- Open the demo in a second tab: `<your-vercel-url>/`. Do not press Train yet.
- Slides: arrow keys or space to move. Demo: Space trains, R resets, D turns weight decay off and on.

## Slides (3:00)

| # | Slide | Who | Time | What to say |
|---|---|---|---|---|
| 1 | Watching grokking happen | Yusuf | 0:10 | We are Yusuf and Prattay. Our paper is Grokking, from OpenAI. It is about a network that has only memorized its data suddenly starting to understand it. |
| 2 | This paper kept going | Yusuf | 0:15 | Normally, when a model aces its training data and fails new data, we call that overfitting and stop. The authors kept training, a thousand times longer, and the model suddenly generalized. They called it grokking. |
| 3 | Fill in the blanks | Yusuf | 0:25 | The data is a math table, a op b equals c, and every number is just a symbol. The network sees part of the table and fills in the rest, like Sudoku. Give the room 3 seconds on the puzzle. Answer: it is addition mod 5 with letters swapped in, and b acts like zero. Real tables are mod 97, 9,409 equations, 2 layer transformer. |
| 4 | 1000× later | Yusuf | 0:25 | Figure 1. Division mod 97 on half the table. Dashed line: training accuracy, 100% before a thousand steps. Solid line: unseen equations, near zero until about 10^5 steps, near 100% at 10^6. This run used plain Adam with no weight decay. Hold that thought. |
| 5 | Less data, longer wait | Prattay | 0:20 | Near 25 to 30% of the data, removing 1% made the time to generalize 40 to 50% longer. That compounds: five points less is about six times longer. |
| 6 | What makes it grok sooner | Prattay | 0:25 | Weight decay was the clear winner and more than halved the data needed. Decay toward the starting weights worked less well. Noise helped, likely by finding flatter minima. With no tricks it still generalized, but only with lots of data. The learning rate had to sit in a narrow window. |
| 7 | It builds a clock | Prattay | 0:20 | For addition mod 97, the output weights put the numbers on a circle, and each step around adds 8. The network rebuilt a clock on its own. On permutations, grokked networks sat in flatter parts of the loss landscape. |
| 8 | Now watch it happen | Prattay | 0:05 | Now Yusuf will show it happening live. Hand over to Yusuf, who switches to the demo tab. |
| 9 | Four things to remember | Prattay | 0:10 | After the demo, Yusuf switches back to the slides. Memorizing is not the end. Less data needs more patience. Weight decay matters most. Real structure shows up inside. |
| 10 | References | Prattay | 0:05 | Our only reference is the paper. Thank you, questions? |

Slides 1 to 8 are about 2:25. Slides 9 and 10 close out after the demo, so the slide time stays near 3:00.

## Live demo (Yusuf, 2:00)

| Time | Do | Say |
|---|---|---|
| 0:00 | Point at the table panel | This network learns a + b mod 31. Faint squares are the 60% it may see. The rest are hidden. |
| 0:10 | Press **Space** (speed Normal) | Watch the dashed line. It memorizes in a couple of seconds. |
| 0:15 | Point at the chart and the readouts | Seen: 100%. Unseen: still guessing. The neuron tiles look like static. Most people would stop here. |
| 0:35 | Wait for the solid line to climb | There it goes. Hidden squares turn solid, neurons turn into clean waves, and the numbers line up on a circle, like the paper's Figure 3. |
| 1:00 | Press **R**, then **D** (decay off), click **Fast**, press **Space** | Now the same run with weight decay off. |
| 1:15 | Wait for the "Stuck" headline | It memorized and it is stuck. |
| 1:25 | Press **D** (decay back on) | Weight decay on... and it groks within seconds. |
| 1:45 | Back to the slides on slide 9, hand over to Prattay | Same story as the paper: memorize, plateau, grok, and weight decay is the lever. Prattay, take us home. |

If anything goes wrong in the demo, press **R** and **Space** and narrate the default run. It groks in about 25 seconds at Normal speed and 15 at Fast.

## Facts to have ready for questions

- Paper setup: 2 layer decoder-only transformer, width 128, 4 heads, about 4×10^5 non-embedding parameters, AdamW with learning rate 10^-3 and weight decay 1, budget 10^5 steps. Figure 1 used Adam with no weight decay and 10^6 steps.
- Our demo is a smaller cousin: one hidden layer of 64 neurons with a square activation, mod 31, full batch AdamW. It is not the paper's model, it shows the same effect in seconds.
- Sharpness result (Appendix A.5): on S5 composition, Spearman correlation of −0.795 between validation accuracy and a sharpness estimate.
