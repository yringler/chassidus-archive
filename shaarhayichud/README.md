# shaarhayichud/

The classes of [Shaar HaYichud Resources](https://www.shaarhayichudresources.com/), the owner's site on the Mitteler Rebbe's sefer Shaar HaYichud. 399 classes, 142.6 hours, all in English: Rabbi Benyamin Walters on the whole sefer and on the Kuntres Inyana Shel Toras HaChassidus, and Rabbi Yossi Markel's more advanced classes on the sefer. They are **linked, not copied** ([linked/README.md](../linked/README.md)): the catalog, the study guides and the audio stay with their project ([repository](https://github.com/yringler/shaar-hayichud-sections)), and the archive reads what the site serves at `/data/v1/`, anew at every build.

They have a mini-site, together with the archive's other classes on the sefer: [sites/docs/minisites/shaar-hayichud.md](../sites/docs/minisites/shaar-hayichud.md).

| File | What |
|---|---|
| [docs/ingest.md](docs/ingest.md) | what is taken and what is not, how titles and chapters are decided, coverage, what happens when something changes there |
| [data/](data/README.md) | the rows, the times Rabbi Walters taught a chapter twice, and the places of 282 classes in the text |
| `source.json` | the address of its data, and which files are read |
| `scripts/build.py`, `scripts/test_build.py` | make `data/` from them; tests |
| `scripts/text.py` | makes the text of the sefer from them, for the pages where a class is followed in it |
