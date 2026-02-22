/**
 * Test script for SimpleAutonomousWorkflow
 *
 * Run with: npm run test:workflow
 * or: ts-node src/workflows/test.ts
 */

import { SimpleAutonomousWorkflow, SimpleAutonomousConfig } from './autonomous-simple.workflow';

async function main() {
  console.log('='.repeat(60));
  console.log('Simple Autonomous Workflow Test');
  console.log('='.repeat(60));

  // Configure the workflow
  const config: SimpleAutonomousConfig = {
    initialPrompt: 'A serene Japanese garden at sunrise, with cherry blossoms gently falling. A small koi pond reflects the golden light, and a traditional wooden bridge spans the water. The camera slowly pans across this peaceful scene.',

    // Generation settings
    clipDuration: 10,              // 10-second clips
    aspectRatio: '16:9',
    resolution: '720p',

    // Analysis settings
    analysisDuration: 3,           // Extract last 3 seconds
    frameSampleCount: 3,           // Sample 3 frames

    // Limits
    maxClips: 3,                   // Generate 3 clips for testing
    clipDelayMs: 2000,             // 2 second delay between clips

    // Behavior
    checkConclusion: true,         // Check for natural ending
  };

  console.log('\nConfiguration:');
  console.log(JSON.stringify(config, null, 2));

  // Create workflow
  const workflow = new SimpleAutonomousWorkflow(config);

  console.log('\nStarting workflow...\n');

  // Start the workflow
  await workflow.start();

  // Get final state
  const finalState = workflow.getState();

  console.log('\n' + '='.repeat(60));
  console.log('Workflow completed!');
  console.log('='.repeat(60));
  console.log('\nFinal State:');
  console.log(JSON.stringify(finalState, null, 2));
  console.log(`\nTotal clips generated: ${finalState.currentClipNumber}`);
  console.log(`Total duration: ${finalState.totalDuration}s`);
  console.log(`\nClips saved to: storage/clips/`);
  console.log(`Cumulative movie: storage/clips/cumulative-movie.mp4`);
}

// Run the test
if (require.main === module) {
  main().catch(error => {
    console.error('Test failed:', error);
    process.exit(1);
  });
}

export { main };
