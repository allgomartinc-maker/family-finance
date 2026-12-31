# ScaryFixes

Live at https://pnmerchants.com. Static site, no server code, no monthly software cost.

- `site/` the finished website (what's on Hostinger)
- `social/` ready-to-post videos, pins, profile art and captions (`POSTS.md`)
- `src/` the source. All guide text is in `src/guides.py`

## Change something

    cd src
    python3 build.py && node render.cjs && python3 shrink.py && python3 posts.py && python3 check.py

Text-only changes don't need `render.cjs` or `shrink.py`. Then upload `site/` to `public_html`.
The domain, contact email and Amazon tag are at the top of `build.py`.
