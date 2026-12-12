# Ear Training Buddy

This is the patient ear training buddy you've always wanted. It's a web app that can play notes, intervals and chords
randomly or diatonically. [Available live here](https://pianosnake.com/ear-training-buddy/).

Choose how many notes you'd like to hear played at once by clicking __1__, __2__, __3__ or __4__.

*  With __1__ note you can test your relative pitch by comparing the played note to the reference note.
*  With __2__ notes you can test your interval recognition. For more of a challenge play the reference note and try to identify the interval pitches. In diatonic mode, Buddy will play both random notes from the major key of the reference note.
*  With __3__ notes you can try recognizing major, minor, diminished or augmented triads. For more of a challenge name the root of the chord or try to hear the relationship of the reference note within the played chord, ie, _A_ would be a 6th in _F Major_.
*  With __4__ notes  you can try recognizing chords like major 7, minor 7th, dominant, major 6th, minor major and half-diminished.

Some extra options exist for making the exercise harder or easier:

* In __Diatonic__ mode the random notes or chords will be taken from the major key of the reference note.
* __Make reference note part of chord__ option will 'pivot' the 3 or 4 note chord around the reference note. If _A_ is the reference note, Buddy might play an _F Major_ chord because _A_ is the 3rd of that chord. Buddy won't play an _E flat Major_ because that chord does not contain A.
* With __Open voicings__ checked, Buddy will play the 3 and 4 note chords with an open piano voicing, spreading the notes over the
keyboard for a more realistic playing style.

The following keyboard shortcuts are provided to speed up the exercise:

- __A__ Play reference note
- __R__ Play a random note, interval or chord
- __H__ Play the interval or chord melodically. Plays slower each time it's pressed.
- __SPACE__ Show the answer

It works offline: on a phone, **Add to Home Screen** installs it as an app, and the piano samples are kept on the
device after the first visit (one 520 KB file).

The sounds are real piano samples from the [University of Iowa Musical Instrument Samples](http://theremin.music.uiowa.edu/MIS.html) available in the Public Domain.

## Development

The page is plain HTML, CSS and JavaScript modules (ES modules, starting at `js/index.js`), with no framework. Node
24 (`.nvmrc`: `nvm use` in this folder) runs the local server, the tests and the build, as on GitHub:

```sh
npm install         # once: esbuild (the build) and http-server (the local server)
npm start           # http://localhost:8000, the modules as they are, no caching
npm test            # the unit tests in tests/, in Node
npm run build       # the site as GitHub Pages publishes it, in _site/: the modules bundled into one minified js/bundle.js
npm run preview     # the build, served at http://localhost:8001
npm run sprite      # sounds/piano.mp3 from the recordings in sounds/ (needs ffmpeg); after changing SPRITE in js/Playable.js
```

Every push to `master` runs the tests and publishes the build (`.github/workflows/pages.yml`). The version at the
bottom of the page is `package.json`'s major.minor with the number of commits as the patch.

The piano is one sprite, `sounds/piano.mp3`: a recording every third key, each re-pitched up to a semitone for the keys
beside it (as a SoundFont maps a key range onto a sample). The recordings in `sounds/` are its source and aren't
published.

`sw.js` (the service worker) runs only on the published site, or locally with `?sw` in the address: during
development the files always come fresh. `images/icon-*.png` are made from `images/icon.svg`
(`rsvg-convert -w 512 -h 512 images/icon.svg -o images/icon-512.png`).
