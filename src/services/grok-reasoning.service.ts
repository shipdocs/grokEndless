/**
 * Grok Reasoning Service
 * Handles complex reasoning and text generation through xAI's Grok API
 */

import axios, { AxiosInstance } from 'axios';
import { logger } from '../utils/logger';

/**
 * Story decomposition options
 */
export interface StoryDecompositionOptions {
  /** Target number of scenes */
  targetSceneCount?: number;
  /** Genre or style hints */
  genre?: string;
  /** Target audience */
  audience?: string;
  /** Additional story constraints */
  constraints?: string[];
}

/**
 * Scene structure
 */
export interface Scene {
  /** Scene number */
  number: number;
  /** Scene title */
  title: string;
  /** Detailed scene description */
  description: string;
  /** Main characters in scene */
  characters: string[];
  /** Setting/location */
  setting: string;
  /** Action beats */
  beats: string[];
  /** Estimated duration in seconds */
  estimatedDuration: number;
  /** Visual style notes */
  visualNotes?: string;
  /** Camera angles/movements */
  cameraNotes?: string[];
  /** Mood/atmosphere */
  mood: string;
  /** Key props or objects */
  props?: string[];
}

/**
 * Story decomposition result
 */
export interface StoryDecomposition {
  /** Complete story breakdown */
  scenes: Scene[];
  /** Overall narrative arc */
  narrativeArc: {
    setup: string;
    confrontation: string;
    resolution: string;
  };
  /** Total estimated duration */
  totalDuration: number;
  /** Main characters across all scenes */
  characters: string[];
  /** Primary settings */
  settings: string[];
  /** Suggested visual style */
  visualStyle: string;
}

/**
 * Scene prompt generation options
 */
export interface ScenePromptOptions {
  /** Include visual style details */
  includeStyle?: boolean;
  /** Include camera directions */
  includeCamera?: boolean;
  /** Include lighting cues */
  includeLighting?: boolean;
  /** Maximum prompt length */
  maxLength?: number;
  /** Custom prompt template */
  template?: string;
}

/**
 * Generated scene prompt
 */
export interface GeneratedPrompt {
  /** Optimized prompt for video generation */
  prompt: string;
  /** Negative prompt (what to avoid) */
  negativePrompt?: string;
  /** Suggested aspect ratio */
  aspectRatio?: string;
  /** Suggested duration */
  duration?: number;
  /** Suggested style modifiers */
  styleModifiers?: string[];
}

/**
 * Prompt refinement options
 */
export interface PromptRefinementOptions {
  /** Target video length */
  targetDuration?: number;
  /** Desired style */
  style?: string;
  /** Focus areas to emphasize */
  focusAreas?: string[];
  /** Elements to reduce/remove */
  avoidElements?: string[];
  /** Previous iterations to learn from */
  previousPrompts?: string[];
  /** Quality improvements needed */
  qualityIssues?: string[];
}

/**
 * Text generation options
 */
export interface TextGenerationOptions {
  /** Temperature (0-2, lower = more focused) */
  temperature?: number;
  /** Maximum tokens to generate */
  maxTokens?: number;
  /** Top-p sampling */
  topP?: number;
  /** Stop sequences */
  stopSequences?: string[];
  /** Seed for reproducibility */
  seed?: number;
}

/**
 * Chat message format
 */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Grok Reasoning Service class
 */
export class GrokReasoningService {
  private client: AxiosInstance;
  private apiKey: string;
  private baseURL: string;
  private model: string;

  constructor() {
    this.apiKey = process.env.XAI_API_KEY || '';

    if (!this.apiKey) {
      throw new Error('XAI_API_KEY environment variable is required');
    }

    this.baseURL = process.env.XAI_API_URL || 'https://api.x.ai/v1';
    this.model = process.env.XAI_REASONING_MODEL || 'grok-4-1-fast-reasoning';

    this.client = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 120000, // 2 minute timeout for complex reasoning
    });

    logger.info('GrokReasoningService initialized', { model: this.model });
  }

  /**
   * Decompose a story into individual scenes
   */
  async decomposeStory(
    story: string,
    options: StoryDecompositionOptions = {}
  ): Promise<StoryDecomposition> {
    try {
      logger.info('Decomposing story into scenes', {
        storyLength: story.length,
        targetSceneCount: options.targetSceneCount,
        genre: options.genre,
      });

      const systemPrompt = this.buildStoryDecompositionSystemPrompt(options);
      const userPrompt = this.buildStoryDecompositionUserPrompt(story, options);

      const response = await this.client.post('/chat/completions', {
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
        max_tokens: 8192,
      });

      const content = response.data.choices[0]?.message?.content;

      if (!content) {
        throw new Error('Empty response from reasoning API');
      }

      const result = this.parseStoryDecomposition(content);

      logger.info('Story decomposition completed', {
        sceneCount: result.scenes.length,
        totalDuration: result.totalDuration,
        characterCount: result.characters.length,
      });

      return result;
    } catch (error) {
      logger.error('Failed to decompose story', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw this.handleError(error);
    }
  }

  /**
   * Generate optimized prompts for each scene
   */
  async generateScenePrompts(
    scenes: Scene[],
    options: ScenePromptOptions = {}
  ): Promise<Map<number, GeneratedPrompt>> {
    try {
      logger.info('Generating prompts for scenes', {
        sceneCount: scenes.length,
        includeStyle: options.includeStyle,
        includeCamera: options.includeCamera,
      });

      const prompts = new Map<number, GeneratedPrompt>();

      for (const scene of scenes) {
        const prompt = await this.generateSingleScenePrompt(scene, options);
        prompts.set(scene.number, prompt);
      }

      logger.info('Scene prompts generated', {
        promptCount: prompts.size,
      });

      return prompts;
    } catch (error) {
      logger.error('Failed to generate scene prompts', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw this.handleError(error);
    }
  }

  /**
   * Refine and improve a prompt
   */
  async refinePrompt(
    prompt: string,
    options: PromptRefinementOptions = {}
  ): Promise<GeneratedPrompt> {
    try {
      logger.info('Refining prompt', {
        originalLength: prompt.length,
        targetDuration: options.targetDuration,
        style: options.style,
      });

      const systemPrompt = `You are an expert at writing prompts for AI video generation.
Your task is to refine and improve user prompts to create better video generation results.

Key principles:
- Be specific and descriptive
- Include visual details about lighting, camera work, and style
- Keep prompts concise but information-dense
- Focus on what should be IN the frame
- Include motion and action cues
- Add appropriate style modifiers`;

      let userPrompt = `Refine the following video generation prompt:\n\n${prompt}\n\n`;

      if (options.targetDuration) {
        userPrompt += `Target duration: ${options.targetDuration} seconds\n`;
      }

      if (options.style) {
        userPrompt += `Desired style: ${options.style}\n`;
      }

      if (options.focusAreas?.length) {
        userPrompt += `Emphasize: ${options.focusAreas.join(', ')}\n`;
      }

      if (options.avoidElements?.length) {
        userPrompt += `Avoid: ${options.avoidElements.join(', ')}\n`;
      }

      if (options.previousPrompts?.length) {
        userPrompt += `\nPrevious iterations to learn from:\n`;
        options.previousPrompts.forEach((p, i) => {
          userPrompt += `${i + 1}. ${p}\n`;
        });
      }

      if (options.qualityIssues?.length) {
        userPrompt += `\nQuality issues to address: ${options.qualityIssues.join(', ')}\n`;
      }

      userPrompt += `\nReturn a JSON object with:
{
  "prompt": "refined prompt text",
  "negativePrompt": "what to avoid in the video",
  "aspectRatio": "suggested aspect ratio",
  "duration": suggested duration in seconds,
  "styleModifiers": ["array", "of", "style", "keywords"]
}`;

      const response = await this.client.post('/chat/completions', {
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.8,
        max_tokens: 2048,
      });

      const content = response.data.choices[0]?.message?.content;

      if (!content) {
        throw new Error('Empty response from reasoning API');
      }

      const result = JSON.parse(content);

      logger.info('Prompt refinement completed', {
        originalLength: prompt.length,
        refinedLength: result.prompt?.length || 0,
        hasNegativePrompt: !!result.negativePrompt,
      });

      return {
        prompt: result.prompt || prompt,
        negativePrompt: result.negativePrompt,
        aspectRatio: result.aspectRatio || '16:9',
        duration: result.duration || 5,
        styleModifiers: result.styleModifiers || [],
      };
    } catch (error) {
      logger.error('Failed to refine prompt', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw this.handleError(error);
    }
  }

  /**
   * Generate creative story continuation
   */
  async continueStory(
    context: string,
    previousEvents: string[],
    options: {
      length?: 'short' | 'medium' | 'long';
      tone?: string;
      includeDialogue?: boolean;
    } = {}
  ): Promise<string> {
    try {
      logger.info('Generating story continuation', {
        contextLength: context.length,
        previousEventsCount: previousEvents.length,
        tone: options.tone,
      });

      const systemPrompt = `You are a creative storyteller skilled at continuing narratives in a compelling way.
Maintain consistency with established characters, setting, and tone.
Create engaging plot developments that flow naturally from what came before.`;

      let userPrompt = `Context: ${context}\n\n`;
      userPrompt += `Previous events:\n${previousEvents.join('\n- ')}\n\n`;
      userPrompt += `Continue the story.`;

      if (options.length) {
        userPrompt += ` Length: ${options.length}`;
      }

      if (options.tone) {
        userPrompt += ` Tone: ${options.tone}`;
      }

      if (options.includeDialogue !== undefined) {
        userPrompt += ` Include dialogue: ${options.includeDialogue}`;
      }

      const response = await this.client.post('/chat/completions', {
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.9,
        max_tokens: 4096,
      });

      const continuation = response.data.choices[0]?.message?.content || '';

      logger.info('Story continuation generated', {
        length: continuation.length,
      });

      return continuation;
    } catch (error) {
      logger.error('Failed to continue story', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw this.handleError(error);
    }
  }

  /**
   * Generate character descriptions
   */
  async generateCharacterDescriptions(
    characterNames: string[],
    context: string
  ): Promise<Map<string, {
    appearance: string;
    personality: string;
    role: string;
    visualConsistencyNotes: string[];
  }>> {
    try {
      logger.info('Generating character descriptions', {
        characterCount: characterNames.length,
      });

      const systemPrompt = `You are creating detailed character descriptions for video generation.
Focus on visual traits that can be consistently depicted across multiple scenes.
Include appearance, personality traits, and role in the story.`;

      const userPrompt = `Story context: ${context}\n\n` +
        `Generate detailed character descriptions for:\n${characterNames.join('\n')}\n\n` +
        `Return a JSON object with each character as a key, containing:
{
  "appearance": "detailed visual description",
  "personality": "key traits",
  "role": "character's role in story",
  "visualConsistencyNotes": ["specific", "visual", "markers", "to", "maintain"]
}`;

      const response = await this.client.post('/chat/completions', {
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
        max_tokens: 4096,
      });

      const content = response.data.choices[0]?.message?.content;

      if (!content) {
        throw new Error('Empty response from reasoning API');
      }

      const descriptions = JSON.parse(content);
      const resultMap = new Map();

      for (const [name, desc] of Object.entries(descriptions)) {
        resultMap.set(name, desc);
      }

      logger.info('Character descriptions generated', {
        count: resultMap.size,
      });

      return resultMap;
    } catch (error) {
      logger.error('Failed to generate character descriptions', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw this.handleError(error);
    }
  }

  /**
   * General text generation with custom messages
   */
  async generateText(
    messages: ChatMessage[],
    options: TextGenerationOptions = {}
  ): Promise<string> {
    try {
      const response = await this.client.post('/chat/completions', {
        model: this.model,
        messages,
        temperature: options.temperature || 0.7,
        max_tokens: options.maxTokens || 4096,
        top_p: options.topP,
        stop: options.stopSequences,
        seed: options.seed,
      });

      return response.data.choices[0]?.message?.content || '';
    } catch (error) {
      logger.error('Failed to generate text', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw this.handleError(error);
    }
  }

  /**
   * Build system prompt for story decomposition
   */
  private buildStoryDecompositionSystemPrompt(
    options: StoryDecompositionOptions
  ): string {
    let prompt = `You are an expert storyteller and screenwriter.
Your task is to decompose a story into individual video scenes suitable for AI video generation.

Each scene should be:
- Self-contained and visually coherent
- 5-10 seconds in duration
- Rich in visual detail
- Clear about action, setting, and mood`;

    if (options.targetSceneCount) {
      prompt += `\n\nTarget approximately ${options.targetSceneCount} scenes.`;
    }

    if (options.genre) {
      prompt += `\n\nGenre: ${options.genre}`;
    }

    if (options.audience) {
      prompt += `\n\nTarget audience: ${options.audience}`;
    }

    if (options.constraints?.length) {
      prompt += `\n\nConstraints:\n${options.constraints.join('\n')}`;
    }

    return prompt;
  }

  /**
   * Build user prompt for story decomposition
   */
  private buildStoryDecompositionUserPrompt(
    story: string,
    options: StoryDecompositionOptions
  ): string {
    let prompt = `Decompose the following story into scenes:\n\n${story}\n\n`;
    prompt += `Return a JSON object with this structure:
{
  "scenes": [
    {
      "number": 1,
      "title": "Scene title",
      "description": "Detailed visual description",
      "characters": ["Character names"],
      "setting": "Location description",
      "beats": ["Action beat 1", "Action beat 2"],
      "estimatedDuration": 7,
      "visualNotes": "Style notes",
      "cameraNotes": ["Camera angle 1", "Camera movement"],
      "mood": "Atmosphere description",
      "props": ["Key objects"]
    }
  ],
  "narrativeArc": {
    "setup": "Beginning",
    "confrontation": "Middle",
    "resolution": "Ending"
  },
  "totalDuration": 45,
  "characters": ["All character names"],
  "settings": ["All locations"],
  "visualStyle": "Overall visual style description"
}`;

    return prompt;
  }

  /**
   * Generate a single scene prompt
   */
  private async generateSingleScenePrompt(
    scene: Scene,
    options: ScenePromptOptions
  ): Promise<GeneratedPrompt> {
    const systemPrompt = `You are an expert at writing prompts for AI video generation.
Create detailed, evocative prompts that will produce high-quality video outputs.`;

    let userPrompt = `Create a video generation prompt for this scene:\n\n`;
    userPrompt += `Title: ${scene.title}\n`;
    userPrompt += `Description: ${scene.description}\n`;
    userPrompt += `Setting: ${scene.setting}\n`;
    userPrompt += `Action: ${scene.beats.join(' → ')}\n`;
    userPrompt += `Mood: ${scene.mood}\n`;

    if (options.includeStyle && scene.visualNotes) {
      userPrompt += `Style: ${scene.visualNotes}\n`;
    }

    if (options.includeCamera && scene.cameraNotes) {
      userPrompt += `Camera: ${scene.cameraNotes.join(', ')}\n`;
    }

    if (options.includeLighting) {
      userPrompt += `Include detailed lighting cues.\n`;
    }

    if (options.maxLength) {
      userPrompt += `\nKeep prompt under ${options.maxLength} characters.`;
    }

    userPrompt += `\n\nReturn JSON with: { "prompt": "...", "negativePrompt": "...", "duration": 5, "aspectRatio": "16:9" }`;

    const response = await this.client.post('/chat/completions', {
      model: this.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.8,
      max_tokens: 2048,
    });

    const content = response.data.choices[0]?.message?.content;

    if (!content) {
      throw new Error('Empty response from reasoning API');
    }

    const result = JSON.parse(content);

    return {
      prompt: result.prompt || scene.description,
      negativePrompt: result.negativePrompt,
      aspectRatio: result.aspectRatio || '16:9',
      duration: result.duration || scene.estimatedDuration,
      styleModifiers: result.styleModifiers || [],
    };
  }

  /**
   * Parse story decomposition result
   */
  private parseStoryDecomposition(content: string): StoryDecomposition {
    try {
      const parsed = JSON.parse(content);

      return {
        scenes: parsed.scenes || [],
        narrativeArc: parsed.narrativeArc || {
          setup: '',
          confrontation: '',
          resolution: '',
        },
        totalDuration: parsed.totalDuration || 0,
        characters: parsed.characters || [],
        settings: parsed.settings || [],
        visualStyle: parsed.visualStyle || '',
      };
    } catch (error) {
      logger.error('Failed to parse story decomposition', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new Error('Invalid response format from story decomposition');
    }
  }

  /**
   * Handle and normalize errors
   */
  private handleError(error: unknown): Error {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.error?.message ||
        error.response?.data?.message ||
        error.message;

      return new Error(`xAI Reasoning API error: ${message}`);
    }

    if (error instanceof Error) {
      return error;
    }

    return new Error(`Unknown error: ${String(error)}`);
  }
}

// Export singleton instance
export const grokReasoningService = new GrokReasoningService();
