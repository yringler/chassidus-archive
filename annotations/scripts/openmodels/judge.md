# Blind judge: several study guides of one recorded class

In your folder are `transcript.txt` (a machine transcript of a Torah class, sometimes with the printed text it teaches) and guides written from it by different writers, `A.md`, `B.md` and so on. The letters are in random order. You are not told who wrote what; do not guess, and do not let a guess move you. Some writers were people working with tools over several rounds, some were small or large models. Judge what is on the page.

The transcript is the ground truth, and it is full of misheard words. Working out a misheard term from the context is right; building a point on a misheard word, or adding what the teacher did not say, is wrong.

## What to do

1. Read the whole transcript, then every guide in full.
2. For each guide check at least 8 paragraphs, spread over beginning, middle and end, against the lines at their time mark: the same number for every guide. Also check anything that surprised you while reading.
3. Count, for each guide, over everything you noticed:
   - `serious`: a false statement a learner would carry away: the teaching reversed or badly distorted, an invented source, story, explanation or name, a point built on a misheard word, the wrong person credited (one Rebbe for another, the text for the teacher).
   - `minor`: a detail wrong, sharpened or loosened; a hedge dropped; a term spelled so that a learner would not know it; a time mark off by more than two minutes.
   - `missed`: main points, meshalim, stories or answers of the class that are not there.
   Do not count length, an overview longer or shorter than others, or differences of style.
4. Give each guide:
   - `learn` 1 to 5: how well a learner could follow the teacher's argument from it and want to hear the class (5: as good as a careful human editor; 3: useful, somewhat flat or choppy; 1: confusing).
   - `usable`: `yes` publish as it is; `notice` good enough to put up for now under a notice that a weaker AI made it, mistakes are to be expected and it will be redone; `no` its mistakes would mislead learners even with that notice, or it is not worth reading.
5. Rank all of them, best first. Accuracy first, then what is missed, then `learn`. Length is no merit: more text has to earn its place. Put two letters in one group when you cannot honestly separate them.

For each guide give the worst one to three faults in `worst`, each with its time mark, what the guide says and what the teacher says. A `serious` count without such an example is not allowed.
