const fetch = require('node-fetch');

async function testGeneration() {
  const storyRes = await fetch('http://localhost:3000/api/stories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      storyText: "A funny cat in space",
      duration: 5,
      fps: 24,
      resolution: "720p"
    })
  });
  const story = await storyRes.json();
  console.log("Story Created", story.id);
  
  const genRes = await fetch(`http://localhost:3000/api/stories/${story.id}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  const genResult = await genRes.json();
  console.log("Generation Triggered", genResult);
}

testGeneration().catch(console.error);
