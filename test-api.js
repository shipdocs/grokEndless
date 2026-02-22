const http = require('http');

const req = http.request({
  hostname: 'localhost',
  port: 3000,
  path: '/api/stories',
  method: 'POST',
  headers: { 'Content-Type': 'application/json' }
}, res => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    let story;
    try {
      story = JSON.parse(data);
    } catch(e) {
      console.log('Error parsing story:', data);
      return;
    }
    console.log('Story Created:', story.id);
    
    // Create prompt
    const promptReq = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/stories/' + story.id + '/prompts',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, pRes => {
       let pData = '';
       pRes.on('data', chunk => pData += chunk);
       pRes.on('end', () => {
          console.log('Prompt Created:', pData);
          
          const genReq = http.request({
            hostname: 'localhost',
            port: 3000,
            path: '/api/stories/' + story.id + '/generate',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
          }, res2 => {
            let data2 = '';
            res2.on('data', chunk => data2 += chunk);
            res2.on('end', () => {
              console.log('Generation Triggered:', data2);
            });
          });
          genReq.end();
       });
    });
    promptReq.write(JSON.stringify({ text: 'A dog looking at the moon cinematic wide high quality', duration: 5 }));
    promptReq.end();
  });
});
req.write(JSON.stringify({
  storyText: 'A dog on the moon',
  style: 'cinematic',
  resolution: '720p',
  duration: 5,
  fps: 24
}));
req.on('error', e => console.log('REQ ERROR', e));
req.end();
