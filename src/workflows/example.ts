/**
 * Example usage of SimpleAutonomousWorkflow
 *
 * This demonstrates how to use the simple autonomous workflow for standalone video generation.
 */

import {
  SimpleAutonomousWorkflow,
  SimpleAutonomousConfig
} from './autonomous-simple.workflow';

/**
 * Example 1: Basic usage with minimal config
 */
async function basicExample() {
  const config: SimpleAutonomousConfig = {
    initialPrompt: 'A peaceful sunrise over a mountain lake, with golden light reflecting on the calm water. Camera slowly pans across the landscape as birds fly in the distance.',
  };

  const workflow = new SimpleAutonomousWorkflow(config);

  // Start the workflow (runs indefinitely until stopped or natural conclusion)
  await workflow.start();

  // Later, to stop:
  // await workflow.stop();
}

/**
 * Example 2: Configured workflow with limits
 */
async function configuredExample() {
  const config: SimpleAutonomousConfig = {
    initialPrompt: 'An astronaut exploring an alien planet, discovering strange glowing plants. The landscape has two suns in the sky and purple vegetation.',
    clipDuration: 10,
    analysisDuration: 3,
    frameSampleCount: 3,
    aspectRatio: '16:9',
    resolution: '720p',
    maxClips: 5, // Generate 5 clips then stop
    clipDelayMs: 2000, // 2 second delay between clips
    checkConclusion: true, // Check for natural ending
  };

  const workflow = new SimpleAutonomousWorkflow(config);

  await workflow.start();
}

/**
 * Example 3: Interactive workflow with pause/resume
 */
async function interactiveExample() {
  const config: SimpleAutonomousConfig = {
    initialPrompt: 'A detective walking through a rainy noir city at night, neon signs reflecting on wet streets. Atmospheric shadows and moody lighting.',
    maxClips: 0, // Indefinite
  };

  const workflow = new SimpleAutonomousWorkflow(config);

  // Start in background
  const workflowPromise = workflow.start();

  // Check state
  let state = workflow.getState();
  console.log('Current state:', state);

  // Simulate external control
  setTimeout(async () => {
    console.log('Pausing workflow...');
    await workflow.pause();
  }, 30000); // Pause after 30 seconds

  setTimeout(async () => {
    console.log('Resuming workflow...');
    await workflow.resume();
  }, 60000); // Resume after another 30 seconds

  setTimeout(async () => {
    console.log('Stopping workflow...');
    await workflow.stop();
  }, 120000); // Stop after 2 minutes

  await workflowPromise;

  // Final state
  state = workflow.getState();
  console.log('Final state:', state);
}

/**
 * Example 4: Express.js integration
 *
 * This shows how to integrate with an Express API endpoint
 */
import express from 'express';

function setupWorkflowEndpoint(app: express.Application) {
  const activeWorkflows = new Map<string, SimpleAutonomousWorkflow>();

  // Start a new workflow
  app.post('/api/workflows/autonomous/start', async (req, res) => {
    try {
      const config: SimpleAutonomousConfig = req.body;

      const workflow = new SimpleAutonomousWorkflow(config);
      const workflowId = `workflow-${Date.now()}`;

      activeWorkflows.set(workflowId, workflow);

      // Start without waiting
      workflow.start().catch(error => {
        console.error(`Workflow ${workflowId} error:`, error);
      });

      res.json({
        success: true,
        workflowId,
        state: workflow.getState(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  // Pause a workflow
  app.post('/api/workflows/autonomous/:id/pause', async (req, res) => {
    try {
      const workflow = activeWorkflows.get(req.params.id);
      if (!workflow) {
        return res.status(404).json({ success: false, error: 'Workflow not found' });
      }

      await workflow.pause();

      res.json({
        success: true,
        state: workflow.getState(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  // Resume a workflow
  app.post('/api/workflows/autonomous/:id/resume', async (req, res) => {
    try {
      const workflow = activeWorkflows.get(req.params.id);
      if (!workflow) {
        return res.status(404).json({ success: false, error: 'Workflow not found' });
      }

      await workflow.resume();

      res.json({
        success: true,
        state: workflow.getState(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  // Stop a workflow
  app.post('/api/workflows/autonomous/:id/stop', async (req, res) => {
    try {
      const workflow = activeWorkflows.get(req.params.id);
      if (!workflow) {
        return res.status(404).json({ success: false, error: 'Workflow not found' });
      }

      await workflow.stop();

      activeWorkflows.delete(req.params.id);

      res.json({
        success: true,
        state: workflow.getState(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  // Get workflow state
  app.get('/api/workflows/autonomous/:id/state', async (req, res) => {
    try {
      const workflow = activeWorkflows.get(req.params.id);
      if (!workflow) {
        return res.status(404).json({ success: false, error: 'Workflow not found' });
      }

      res.json({
        success: true,
        state: workflow.getState(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  // SSE progress events are handled by /api/events endpoint
}

// Export for use
export {
  basicExample,
  configuredExample,
  interactiveExample,
  setupWorkflowEndpoint,
};
