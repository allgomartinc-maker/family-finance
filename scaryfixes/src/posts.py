"""Writes ../social/POSTS.md: captions and a 30-day posting calendar."""
import pathlib
from guides import GUIDES
S="https://pnmerchants.com"
T={"Car":"#carhacks #cartok #carorganization","Kitchen":"#kitchenhacks #cleantok #kitchentips","Bathroom":"#cleaningtips #bathroomhacks #hometips","Home":"#homehacks #diyhome #renterfriendly"}
o=["# ScaryFixes posts: copy and paste","","Each post links to our own guide, never straight to Amazon. Music: use only sounds the app offers to business accounts.","","## Profile text (same everywhere)","","- **Name:** ScaryFixes","- **Handle:** @scaryfixes (backup: @scaryfixes.home)",f"- **Bio:** Small fixes for things that drive you nuts. Home, kitchen, car. New fix every day.",f"- **Link:** {S}","","## 30-day calendar","","| Day | Post this | Where |","|---|---|---|"]
for d in range(30):
    x=GUIDES[d%10]
    w=[("Video","TikTok, YouTube Shorts, Instagram Reels, Facebook Reels"),("Pin image","Pinterest, Facebook"),("Video as a Pin, with the second caption","Pinterest")][d//10]
    o.append(f"| {d+1} | {w[0]}: `{x['slug']}` | {w[1]} |")
for i,x in enumerate(GUIDES,1):
    u=f"{S}/fixes/{x['slug']}/"
    o+=["",f"## {i}. {x['title']}","",f"Files: `videos/{x['slug']}.mp4` and `pins/{x['slug']}.png`","",f"**TikTok, Reels, Shorts**","",f"> {x['hook'].rstrip('.')}. {x['short'][0]}, {x['short'][1][0].lower()+x['short'][1][1:]}, and you're halfway there. Full steps at pnmerchants.com. What's broken at your place? {T[x['cat']]}","","**Pinterest title**","",f"> {x['title']}","","**Pinterest description**","",f"> {x['excerpt']} Step-by-step guide with what you need and when to skip it. {x['time']}, {x['budget'].lower()}.","","**Second caption**","",f"> {x['problem'].split('. ')[0]}. Here's the fix.","",f"Link: {u}"]
pathlib.Path(__file__).resolve().parent.parent.joinpath("social/POSTS.md").write_text("\n".join(o)+"\n")
