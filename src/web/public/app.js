// ===================================
// Grok Endless - Frontend Application
// ===================================

// API Base URL (adjust based on your backend)
const API_BASE = '/api';

// Application State
const AppState = {
    currentView: 'create',
    currentStory: null,
    generationStory: null,
    stories: [],
    prompts: [],
    seedImages: [],
    generationStatus: {
        status: 'idle',
        progress: 0,
        currentPrompt: null,
        completedVideos: [],
        eventId: null
    },
    eventSource: null,
    isPaused: false,
    startTime: null,
    timerInterval: null
};

// ===================================
// Initialization
// ===================================

document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
});

function initializeApp() {
    setupNavigation();
    setupForms();
    setupFileUpload();
    loadStories();

    // Auto-connect to SSE for live updates
    connectSSE();
}

// ===================================
// Navigation
// ===================================

function setupNavigation() {
    const navButtons = document.querySelectorAll('.nav-btn');

    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const view = btn.dataset.view;
            switchView(view);
        });
    });
}

function switchView(viewName) {
    // Update navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    // Update views
    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
    });
    document.getElementById(`view-${viewName}`).classList.add('active');

    AppState.currentView = viewName;

    // View-specific initialization
    if (viewName === 'prompts') {
        initializePromptsView();
    } else if (viewName === 'generate') {
        initializeGenerateView();
    }
}

// ===================================
// Forms
// ===================================

function setupForms() {
    // Story creation form
    const storyForm = document.getElementById('story-form');
    storyForm.addEventListener('submit', handleStoryCreate);

    // Add prompt form
    const addPromptForm = document.getElementById('add-prompt-form');
    if (addPromptForm) {
        addPromptForm.addEventListener('submit', handleAddPrompt);
    }

    // Generation controls
    setupGenerationControls();

    // Prompt actions
    setupPromptActions();
}

// ===================================
// File Upload
// ===================================

function setupFileUpload() {
    const uploadArea = document.getElementById('seed-upload');
    const fileInput = document.getElementById('seed-input');

    uploadArea.addEventListener('click', () => fileInput.click());

    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
    });

    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('dragover');
    });

    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', (e) => {
        handleFiles(e.target.files);
    });
}

async function handleFiles(files) {
    const validFiles = Array.from(files).filter(file => file.type.startsWith('image/'));

    if (validFiles.length === 0) {
        showToast('error', 'Invalid Files', 'Please upload image files only');
        return;
    }

    showLoading('Uploading images...');

    try {
        for (const file of validFiles) {
            const formData = new FormData();
            formData.append('image', file);

            const response = await fetch(`${API_BASE}/images/upload`, {
                method: 'POST',
                body: formData
            });

            if (!response.ok) throw new Error('Failed to upload image');

            const result = await response.json();
            if (result.success && result.data) {
                AppState.seedImages.push(result.data);
            }
        }

        updateSeedPreview();
        showToast('success', 'Images Uploaded', `${validFiles.length} image(s) uploaded successfully`);
    } catch (error) {
        console.error('Upload error:', error);
        showToast('error', 'Upload Failed', error.message);
    } finally {
        hideLoading();
    }
}

function updateSeedPreview() {
    const preview = document.getElementById('seed-preview');
    preview.innerHTML = '';

    AppState.seedImages.forEach((image, index) => {
        const item = document.createElement('div');
        item.className = 'seed-item';
        item.innerHTML = `
            <img src="${image.url}" alt="Seed image ${index + 1}">
            <button class="remove-btn" data-index="${index}">×</button>
        `;
        preview.appendChild(item);
    });

    // Add remove handlers
    preview.querySelectorAll('.remove-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const index = parseInt(btn.dataset.index);
            AppState.seedImages.splice(index, 1);
            updateSeedPreview();
        });
    });
}

// ===================================
// Story Management
// ===================================

async function handleStoryCreate(e) {
    e.preventDefault();

    const formData = new FormData(e.target);
    const storyData = {
        storyText: formData.get('description') || formData.get('title') || 'Untitled Story',
        style: formData.get('style') || 'cinematic',
        duration: parseInt(formData.get('duration')) || 30,
        fps: parseInt(formData.get('fps')) || 24,
        resolution: formData.get('resolution') || '1080p',
        seedImage: AppState.seedImages.length > 0 ? AppState.seedImages[0].url : null
    };

    showLoading('Creating story...');

    try {
        const response = await fetch(`${API_BASE}/stories`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(storyData)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to create story');
        }

        const story = await response.json();
        showToast('success', 'Story Created', `Story has been created with ID: ${story.id}`);

        // Reset form
        e.target.reset();
        AppState.seedImages = [];
        updateSeedPreview();

        // Reload stories
        await loadStories();
    } catch (error) {
        console.error('Create story error:', error);
        showToast('error', 'Creation Failed', error.message);
    } finally {
        hideLoading();
    }
}

async function loadStories() {
    try {
        const response = await fetch(`${API_BASE}/stories`);
        if (!response.ok) throw new Error('Failed to load stories');

        const stories = await response.json();
        AppState.stories = stories;

        updateStorySelectors();
        updateStoriesList();
    } catch (error) {
        console.error('Load stories error:', error);
        showToast('error', 'Load Failed', 'Could not load stories');
    }
}

function updateStorySelectors() {
    const selectors = ['current-story', 'generation-story'];

    selectors.forEach(selectorId => {
        const select = document.getElementById(selectorId);
        if (!select) return;

        const currentValue = select.value;
        select.innerHTML = '<option value="">Select a story...</option>';

        AppState.stories.forEach(story => {
            const option = document.createElement('option');
            option.value = story.id;
            // Use storyText as title, truncate if too long
            const title = story.storyText || story.id;
            option.textContent = title.length > 50 ? title.substring(0, 50) + '...' : title;
            select.appendChild(option);
        });

        select.value = currentValue;
    });
}

function updateStoriesList() {
    const container = document.getElementById('stories-list');
    const section = document.getElementById('existing-stories');

    if (AppState.stories.length === 0) {
        section.style.display = 'none';
        return;
    }

    section.style.display = 'block';
    container.innerHTML = '';

    AppState.stories.forEach(story => {
        const card = document.createElement('div');
        card.className = 'story-card';
        card.innerHTML = `
            <div class="story-card-icon">📖</div>
            <div class="story-card-content">
                <div class="story-card-title">${escapeHtml(story.storyText || story.id)}</div>
                <div class="story-card-meta">${story.prompts?.length || 0} prompts • ${story.style || 'default'} style</div>
            </div>
            <div class="story-card-actions">
                <button class="btn btn-outline" data-action="select" data-id="${story.id}">Select</button>
            </div>
        `;
        container.appendChild(card);
    });

    // Add click handlers
    container.querySelectorAll('.story-card').forEach(card => {
        card.addEventListener('click', (e) => {
            if (e.target.dataset.action === 'select') {
                const storyId = e.target.dataset.id;
                AppState.currentStory = storyId;
                document.getElementById('current-story').value = storyId;
                switchView('prompts');
            }
        });
    });
}

// ===================================
// Prompts View
// ===================================

function initializePromptsView() {
    const storySelect = document.getElementById('current-story');
    const content = document.getElementById('prompts-content');
    const noStory = document.getElementById('no-story-selected');

    storySelect.addEventListener('change', async () => {
        const storyId = storySelect.value;
        if (!storyId) {
            content.style.display = 'none';
            noStory.style.display = 'block';
            AppState.currentStory = null;
            return;
        }

        AppState.currentStory = storyId;
        await loadPrompts(storyId);
    });
}

async function loadPrompts(storyId) {
    const content = document.getElementById('prompts-content');
    const noStory = document.getElementById('no-story-selected');

    showLoading('Loading prompts...');

    try {
        const response = await fetch(`${API_BASE}/stories/${storyId}/prompts`);
        if (!response.ok) throw new Error('Failed to load prompts');

        const prompts = await response.json();
        AppState.prompts = prompts;

        renderPrompts();
        content.style.display = 'block';
        noStory.style.display = 'none';
    } catch (error) {
        console.error('Load prompts error:', error);
        showToast('error', 'Load Failed', error.message);
    } finally {
        hideLoading();
    }
}

async function handleAddPrompt(e) {
    e.preventDefault();

    if (!AppState.currentStory) {
        showToast('error', 'No Story Selected', 'Please select a story first');
        return;
    }

    const promptText = document.getElementById('prompt-text').value.trim();
    const duration = parseInt(document.getElementById('prompt-duration').value);

    if (!promptText) {
        showToast('error', 'Invalid Input', 'Please enter a prompt');
        return;
    }

    showLoading('Adding prompt...');

    try {
        const response = await fetch(`${API_BASE}/stories/${AppState.currentStory}/prompts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: promptText, duration })
        });

        if (!response.ok) throw new Error('Failed to add prompt');

        const prompt = await response.json();
        AppState.prompts.push(prompt);

        renderPrompts();

        // Reset form
        document.getElementById('prompt-text').value = '';
        document.getElementById('prompt-duration').value = 5;

        showToast('success', 'Prompt Added', 'New prompt has been added to the story');
    } catch (error) {
        console.error('Add prompt error:', error);
        showToast('error', 'Add Failed', error.message);
    } finally {
        hideLoading();
    }
}

function renderPrompts() {
    const container = document.getElementById('prompts-list');
    const countEl = document.getElementById('prompt-count');

    countEl.textContent = `${AppState.prompts.length} prompt${AppState.prompts.length !== 1 ? 's' : ''}`;

    if (AppState.prompts.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="12" y1="8" x2="12" y2="12"/>
                    <line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                <p>No prompts yet. Add your first prompt above.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = '';

    AppState.prompts.forEach((prompt, index) => {
        const item = document.createElement('div');
        item.className = 'prompt-item';
        item.draggable = true;
        item.dataset.index = index;
        item.dataset.id = prompt.id;
        item.innerHTML = `
            <div class="prompt-handle">⋮⋮</div>
            <div class="prompt-content">
                <div class="prompt-text">${escapeHtml(prompt.text)}</div>
                <div class="prompt-meta">
                    <span>Duration: ${prompt.duration}s</span>
                    <span>Order: ${index + 1}</span>
                </div>
            </div>
            <div class="prompt-actions">
                <button class="edit-btn" data-id="${prompt.id}" title="Edit">✎</button>
                <button class="delete-btn" data-id="${prompt.id}" title="Delete">🗑</button>
            </div>
        `;
        container.appendChild(item);
    });

    // Add drag and drop
    setupPromptDragAndDrop();
}

function setupPromptDragAndDrop() {
    const container = document.getElementById('prompts-list');
    let draggedItem = null;

    container.querySelectorAll('.prompt-item').forEach(item => {
        item.addEventListener('dragstart', (e) => {
            draggedItem = item;
            item.classList.add('dragging');
        });

        item.addEventListener('dragend', () => {
            item.classList.remove('dragging');
            draggedItem = null;
        });

        item.addEventListener('dragover', (e) => {
            e.preventDefault();
            if (draggedItem && draggedItem !== item) {
                const rect = item.getBoundingClientRect();
                const midY = rect.top + rect.height / 2;
                if (e.clientY < midY) {
                    item.parentNode.insertBefore(draggedItem, item);
                } else {
                    item.parentNode.insertBefore(draggedItem, item.nextSibling);
                }
            }
        });

        item.addEventListener('drop', async () => {
            await savePromptOrder();
        });
    });
}

async function savePromptOrder() {
    const newOrder = Array.from(document.querySelectorAll('.prompt-item'))
        .map(item => parseInt(item.dataset.id));

    showLoading('Saving order...');

    try {
        const response = await fetch(`${API_BASE}/stories/${AppState.currentStory}/prompts/reorder`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt_ids: newOrder })
        });

        if (!response.ok) throw new Error('Failed to save order');

        await loadPrompts(AppState.currentStory);
        showToast('success', 'Order Saved', 'Prompt order has been updated');
    } catch (error) {
        console.error('Save order error:', error);
        showToast('error', 'Save Failed', error.message);
    } finally {
        hideLoading();
    }
}

function setupPromptActions() {
    // Edit button
    document.addEventListener('click', async (e) => {
        if (e.target.classList.contains('edit-btn')) {
            const promptId = parseInt(e.target.dataset.id);
            const prompt = AppState.prompts.find(p => p.id === promptId);

            if (prompt) {
                const newText = prompt('Edit Prompt', prompt.text);
                if (newText !== null && newText.trim()) {
                    await updatePrompt(promptId, { text: newText.trim() });
                }
            }
        }

        if (e.target.classList.contains('delete-btn')) {
            const promptId = parseInt(e.target.dataset.id);
            if (confirm('Are you sure you want to delete this prompt?')) {
                await deletePrompt(promptId);
            }
        }
    });

    // Optimize prompts button
    const optimizeBtn = document.getElementById('optimize-prompts');
    if (optimizeBtn) {
        optimizeBtn.addEventListener('click', async () => {
            showLoading('Optimizing prompts...');
            try {
                const response = await fetch(`${API_BASE}/stories/${AppState.currentStory}/prompts/optimize`, {
                    method: 'POST'
                });

                if (!response.ok) throw new Error('Failed to optimize prompts');

                await loadPrompts(AppState.currentStory);
                showToast('success', 'Optimization Complete', 'Prompts have been optimized for visual consistency');
            } catch (error) {
                console.error('Optimize error:', error);
                showToast('error', 'Optimization Failed', error.message);
            } finally {
                hideLoading();
            }
        });
    }

    // Clear all button
    const clearBtn = document.getElementById('clear-all-prompts');
    if (clearBtn) {
        clearBtn.addEventListener('click', async () => {
            if (confirm('Are you sure you want to delete all prompts?')) {
                showLoading('Clearing prompts...');
                try {
                    for (const prompt of AppState.prompts) {
                        await fetch(`${API_BASE}/prompts/${prompt.id}`, { method: 'DELETE' });
                    }
                    await loadPrompts(AppState.currentStory);
                    showToast('success', 'Cleared', 'All prompts have been deleted');
                } catch (error) {
                    console.error('Clear error:', error);
                    showToast('error', 'Clear Failed', error.message);
                } finally {
                    hideLoading();
                }
            }
        });
    }
}

async function updatePrompt(promptId, data) {
    showLoading('Updating prompt...');

    try {
        const response = await fetch(`${API_BASE}/prompts/${promptId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (!response.ok) throw new Error('Failed to update prompt');

        await loadPrompts(AppState.currentStory);
        showToast('success', 'Prompt Updated', 'Prompt has been updated');
    } catch (error) {
        console.error('Update prompt error:', error);
        showToast('error', 'Update Failed', error.message);
    } finally {
        hideLoading();
    }
}

async function deletePrompt(promptId) {
    showLoading('Deleting prompt...');

    try {
        const response = await fetch(`${API_BASE}/prompts/${promptId}`, {
            method: 'DELETE'
        });

        if (!response.ok) throw new Error('Failed to delete prompt');

        await loadPrompts(AppState.currentStory);
        showToast('success', 'Prompt Deleted', 'Prompt has been removed');
    } catch (error) {
        console.error('Delete prompt error:', error);
        showToast('error', 'Delete Failed', error.message);
    } finally {
        hideLoading();
    }
}

// ===================================
// Generation View
// ===================================

function initializeGenerateView() {
    const storySelect = document.getElementById('generation-story');
    const content = document.getElementById('generation-content');
    const noStory = document.getElementById('no-generation-story');

    storySelect.addEventListener('change', () => {
        const storyId = storySelect.value;
        if (!storyId) {
            content.style.display = 'none';
            noStory.style.display = 'block';
            AppState.generationStory = null;
            return;
        }

        AppState.generationStory = storyId;
        loadGenerationOverview(storyId);
        content.style.display = 'block';
        noStory.style.display = 'none';
    });
}

async function loadGenerationOverview(storyId) {
    try {
        const response = await fetch(`${API_BASE}/stories/${storyId}/prompts`);
        if (!response.ok) throw new Error('Failed to load prompts');

        const prompts = await response.json();

        // Update estimated cost (example calculation)
        const estimatedCost = prompts.length * 0.05; // $0.05 per prompt
        document.getElementById('estimated-cost').textContent = `$${estimatedCost.toFixed(2)}`;

        // Update timeline
        updateTimeline(prompts);

        // Load generated videos
        await loadGeneratedVideos(storyId);
    } catch (error) {
        console.error('Load overview error:', error);
        showToast('error', 'Load Failed', error.message);
    }
}

function updateTimeline(prompts) {
    const timeline = document.getElementById('timeline');
    timeline.innerHTML = '';

    prompts.forEach((prompt, index) => {
        const item = document.createElement('div');
        item.className = 'timeline-item pending';
        item.dataset.promptId = prompt.id;
        item.innerHTML = `<span class="timeline-item-number">${index + 1}</span>`;
        timeline.appendChild(item);
    });
}

function updateTimelineItem(promptId, status) {
    const item = document.querySelector(`.timeline-item[data-prompt-id="${promptId}"]`);
    if (item) {
        item.className = `timeline-item ${status}`;
    }
}

async function loadGeneratedVideos(storyId) {
    try {
        const response = await fetch(`${API_BASE}/stories/${storyId}/videos`);
        if (!response.ok) throw new Error('Failed to load videos');

        const videos = await response.json();
        renderGeneratedVideos(videos);
    } catch (error) {
        console.error('Load videos error:', error);
    }
}

function renderGeneratedVideos(videos) {
    const container = document.getElementById('generated-list');
    const actions = document.getElementById('download-actions');

    if (videos.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"/>
                    <line x1="7" y1="2" x2="7" y2="22"/>
                    <line x1="17" y1="2" x2="17" y2="22"/>
                    <line x1="2" y1="12" x2="22" y2="12"/>
                </svg>
                <p>No videos generated yet</p>
            </div>
        `;
        actions.style.display = 'none';
        return;
    }

    actions.style.display = 'flex';
    container.innerHTML = '';

    videos.forEach(video => {
        const item = document.createElement('div');
        item.className = 'generated-item';
        item.innerHTML = `
            <div class="generated-video">
                <video src="${video.url}" controls></video>
            </div>
            <div class="generated-info">
                <h5>${escapeHtml(video.prompt_text)}</h5>
                <div class="generated-meta">Duration: ${video.duration}s</div>
                <div class="generated-actions">
                    <button class="btn btn-outline" data-action="download" data-url="${video.url}">
                        ⬇ Download
                    </button>
                    <button class="btn btn-outline" data-action="preview" data-url="${video.url}">
                        ▶ Preview
                    </button>
                </div>
            </div>
        `;
        container.appendChild(item);
    });

    // Add action handlers
    container.querySelectorAll('.btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const action = btn.dataset.action;
            const url = btn.dataset.url;

            if (action === 'download') {
                downloadFile(url, `video_${Date.now()}.mp4`);
            } else if (action === 'preview') {
                openPreview(url);
            }
        });
    });
}

// ===================================
// Generation Controls
// ===================================

function setupGenerationControls() {
    document.getElementById('btn-start').addEventListener('click', startGeneration);
    document.getElementById('btn-pause').addEventListener('click', pauseGeneration);
    document.getElementById('btn-resume').addEventListener('click', resumeGeneration);
    document.getElementById('btn-stop').addEventListener('click', stopGeneration);
    document.getElementById('btn-download-all').addEventListener('click', downloadAllVideos);
}

async function startGeneration() {
    if (!AppState.generationStory) {
        showToast('error', 'No Story', 'Please select a story first');
        return;
    }

    showLoading('Starting generation...');

    try {
        // Show generation modal
        showGenerationModal();
        addGenerationLog('🚀 Starting video generation...');

        const response = await fetch(`${API_BASE}/stories/${AppState.generationStory}/generate`, {
            method: 'POST'
        });

        if (!response.ok) throw new Error('Failed to start generation');

        const data = await response.json();
        AppState.generationStatus.eventId = data.eventId;

        addGenerationLog(`✓ Generation started (Event ID: ${data.eventId})`);

        updateGenerationUI('running');
        connectSSE();
        startTimer();

        showToast('success', 'Generation Started', 'Video generation has begun');
    } catch (error) {
        console.error('Start generation error:', error);
        showToast('error', 'Start Failed', error.message);
    } finally {
        hideLoading();
    }
}

async function pauseGeneration() {
    if (!AppState.generationStatus.eventId) return;

    try {
        await fetch(`${API_BASE}/generation/${AppState.generationStatus.eventId}/pause`, {
            method: 'POST'
        });

        AppState.isPaused = true;
        updateGenerationUI('paused');
        showToast('info', 'Paused', 'Generation has been paused');
    } catch (error) {
        console.error('Pause error:', error);
        showToast('error', 'Pause Failed', error.message);
    }
}

async function resumeGeneration() {
    if (!AppState.generationStatus.eventId) return;

    try {
        await fetch(`${API_BASE}/generation/${AppState.generationStatus.eventId}/resume`, {
            method: 'POST'
        });

        AppState.isPaused = false;
        updateGenerationUI('running');
        showToast('info', 'Resumed', 'Generation has been resumed');
    } catch (error) {
        console.error('Resume error:', error);
        showToast('error', 'Resume Failed', error.message);
    }
}

async function stopGeneration() {
    if (!AppState.generationStatus.eventId) return;

    if (!confirm('Are you sure you want to stop generation?')) return;

    try {
        await fetch(`${API_BASE}/generation/${AppState.generationStatus.eventId}/stop`, {
            method: 'POST'
        });

        disconnectSSE();
        stopTimer();
        updateGenerationUI('stopped');
        showToast('info', 'Stopped', 'Generation has been stopped');
    } catch (error) {
        console.error('Stop error:', error);
        showToast('error', 'Stop Failed', error.message);
    }
}

function updateGenerationUI(status) {
    const startBtn = document.getElementById('btn-start');
    const pauseBtn = document.getElementById('btn-pause');
    const resumeBtn = document.getElementById('btn-resume');
    const stopBtn = document.getElementById('btn-stop');
    const statusBadge = document.getElementById('generation-status');

    // Reset buttons
    startBtn.style.display = 'none';
    pauseBtn.style.display = 'none';
    resumeBtn.style.display = 'none';
    stopBtn.disabled = true;

    switch (status) {
        case 'running':
            pauseBtn.style.display = 'inline-flex';
            stopBtn.disabled = false;
            statusBadge.textContent = 'Running';
            statusBadge.className = 'status-badge running';
            break;
        case 'paused':
            resumeBtn.style.display = 'inline-flex';
            stopBtn.disabled = false;
            statusBadge.textContent = 'Paused';
            statusBadge.className = 'status-badge paused';
            break;
        case 'completed':
            startBtn.style.display = 'inline-flex';
            statusBadge.textContent = 'Completed';
            statusBadge.className = 'status-badge completed';
            break;
        case 'stopped':
            startBtn.style.display = 'inline-flex';
            statusBadge.textContent = 'Stopped';
            statusBadge.className = 'status-badge';
            break;
        default:
            startBtn.style.display = 'inline-flex';
            statusBadge.textContent = 'Ready';
            statusBadge.className = 'status-badge ready';
    }
}

// ===================================
// Server-Sent Events (SSE)
// ===================================

function connectSSE() {
    if (AppState.eventSource) {
        AppState.eventSource.close();
    }

    // Connect to the main SSE endpoint
    AppState.eventSource = new EventSource(`${API_BASE}/events`);

    // Log when connection opens
    AppState.eventSource.onopen = (e) => {
        console.log('SSE connection opened successfully');
    };

    AppState.eventSource.addEventListener('generation-progress', (e) => {
        console.log('Raw generation-progress event:', e.data);
        const data = JSON.parse(e.data);
        handleProgressUpdate(data);
    });

    AppState.eventSource.addEventListener('generation-complete', (e) => {
        console.log('Raw generation-complete event:', e.data);
        const data = JSON.parse(e.data);
        handleGenerationComplete(data);
    });

    AppState.eventSource.addEventListener('generation-error', (e) => {
        console.log('Raw generation-error event:', e.data);
        const data = JSON.parse(e.data);
        handleGenerationError(data);
    });

    AppState.eventSource.addEventListener('test', (e) => {
        console.log('Raw test event:', e.data);
        const data = JSON.parse(e.data);
        addGenerationLog(`Test event: ${data.message}`);
    });

    AppState.eventSource.addEventListener('connected', (e) => {
        console.log('SSE connected event:', e.data);
        const data = JSON.parse(e.data);
        addGenerationLog('✅ SSE verbonden met server');
    });

    AppState.eventSource.onerror = (e) => {
        console.error('SSE connection error:', e);
        console.error('EventSource readyState:', AppState.eventSource.readyState);
        // 0 = CONNECTING, 1 = OPEN, 2 = CLOSED

        // Don't close on error - EventSource will auto-reconnect
        if (AppState.eventSource.readyState === 2) {
            console.error('SSE connection closed, will retry...');
            // Try to reconnect after 3 seconds
            setTimeout(() => {
                console.log('Attempting to reconnect SSE...');
                connectSSE();
            }, 3000);
        }
    };

    console.log('SSE connecting to /api/events');
}

function disconnectSSE() {
    if (AppState.eventSource) {
        AppState.eventSource.close();
        AppState.eventSource = null;
    }
}

function handleProgressUpdate(data) {
    console.log('Progress update:', data);

    // Extract relevant fields from backend event
    const {
        prompt_id,
        sceneId,
        current_frame,
        total_frames,
        progress,
        message,
        currentStage,
        sceneNumber,
        totalScenes
    } = data;

    // Show modal if not visible
    showGenerationModal();

    // Update progress display if elements exist
    const progressBar = document.getElementById('overall-progress');
    const progressPercent = document.getElementById('progress-percent');
    const statusMessage = document.getElementById('status-message') || document.getElementById('generation-status-text');

    if (progressBar && progress !== undefined) {
        progressBar.style.width = `${progress}%`;
    }
    if (progressPercent && progress !== undefined) {
        progressPercent.textContent = `${progress}%`;
    }

    // Show status message
    if (statusMessage && message) {
        statusMessage.textContent = message;
    }

    // Update timeline if we have prompt/scene ID
    const id = prompt_id || sceneId;
    if (id) {
        updateTimelineItem(id, 'generating');
    }

    // Add log entry to visual log
    addGenerationLog(message || `Progress: ${progress || 0}% - Stage: ${currentStage}`);
}

function addGenerationLog(message) {
    const logContainer = document.getElementById('generation-log') || document.getElementById('console-log');
    if (!logContainer) return;

    const timestamp = new Date().toLocaleTimeString();
    const logEntry = document.createElement('div');
    logEntry.className = 'log-entry';
    logEntry.innerHTML = `<span class="log-time">[${timestamp}]</span> <span class="log-message">${escapeHtml(message)}</span>`;

    logContainer.appendChild(logEntry);
    logContainer.scrollTop = logContainer.scrollHeight;
}

function showGenerationModal() {
    // Show modal with progress info
    const modal = document.getElementById('generation-modal') || createGenerationModal();
    modal.style.display = 'block';
}

function createGenerationModal() {
    const modal = document.createElement('div');
    modal.id = 'generation-modal';
    modal.className = 'generation-modal';
    modal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h3>🎬 Video Generation</h3>
                <button class="close-btn" onclick="this.closest('.generation-modal').style.display='none'">×</button>
            </div>
            <div class="modal-body">
                <div class="progress-container">
                    <div class="progress-bar">
                        <div id="modal-progress-bar" class="progress-fill"></div>
                    </div>
                    <div class="progress-text">
                        <span id="modal-progress-text">0%</span>
                    </div>
                </div>
                <div id="modal-generation-log" class="generation-log"></div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    return modal;
}

function handleFrameUpdate(data) {
    const { frame_url, prompt_text, duration } = data;

    const previewVideo = document.getElementById('preview-video');
    const placeholder = document.getElementById('preview-placeholder');

    placeholder.style.display = 'none';
    previewVideo.style.display = 'block';
    previewVideo.src = frame_url;

    document.getElementById('current-prompt-text').textContent = prompt_text;
    document.getElementById('current-duration').textContent = `${duration}s`;
}

function handleGenerationComplete(data) {
    console.log('Generation complete:', data);
    const { video_url, prompt_id, storyId, success } = data;

    // Add completion log
    addGenerationLog(success ? '✅ Generation completed successfully!' : '❌ Generation failed');

    // Update timeline
    if (prompt_id) {
        updateTimelineItem(prompt_id, 'completed');
    }

    // Update UI
    updateGenerationUI('complete');

    // Reload stories and prompts
    if (AppState.generationStory) {
        loadPrompts(AppState.generationStory);
        loadGeneratedVideos(AppState.generationStory);
    }

    showToast('success', 'Complete', 'Video generation finished!');
}

function handleGenerationError(error) {
    console.error('Generation error:', error);
    const errorMsg = error?.error || error?.message || 'An error occurred during generation';

    addGenerationLog(`❌ Error: ${errorMsg}`);

    disconnectSSE();
    stopTimer();
    updateGenerationUI('error');
    showToast('error', 'Generation Error', errorMsg);
}

// ===================================
// Timer
// ===================================

function startTimer() {
    AppState.startTime = Date.now();
    AppState.timerInterval = setInterval(updateTimer, 1000);
}

function stopTimer() {
    if (AppState.timerInterval) {
        clearInterval(AppState.timerInterval);
        AppState.timerInterval = null;
    }
}

function updateTimer() {
    const elapsed = Math.floor((Date.now() - AppState.startTime) / 1000);
    const hours = Math.floor(elapsed / 3600);
    const minutes = Math.floor((elapsed % 3600) / 60);
    const seconds = elapsed % 60;

    const formatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    document.getElementById('elapsed-time').textContent = formatted;
}

// ===================================
// Download Functions
// ===================================

async function downloadFile(url, filename) {
    try {
        const response = await fetch(url);
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);

        showToast('success', 'Downloaded', filename);
    } catch (error) {
        console.error('Download error:', error);
        showToast('error', 'Download Failed', error.message);
    }
}

async function downloadAllVideos() {
    const videos = AppState.generationStatus.completedVideos;
    if (videos.length === 0) {
        showToast('info', 'No Videos', 'No videos to download');
        return;
    }

    showToast('info', 'Downloading', `Downloading ${videos.length} video(s)...`);

    for (let i = 0; i < videos.length; i++) {
        await downloadFile(videos[i], `video_${i + 1}.mp4`);
    }
}

function openPreview(url) {
    const previewVideo = document.getElementById('preview-video');
    const placeholder = document.getElementById('preview-placeholder');

    placeholder.style.display = 'none';
    previewVideo.style.display = 'block';
    previewVideo.src = url;
    previewVideo.play();
}

// ===================================
// UI Utilities
// ===================================

function showLoading(text = 'Loading...') {
    const overlay = document.getElementById('loading-overlay');
    const textEl = document.getElementById('loading-text');
    textEl.textContent = text;
    overlay.classList.add('active');
}

function hideLoading() {
    const overlay = document.getElementById('loading-overlay');
    overlay.classList.remove('active');
}

function showToast(type, title, message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <div class="toast-content">
            <div class="toast-title">${escapeHtml(title)}</div>
            <div class="toast-message">${escapeHtml(message)}</div>
        </div>
        <button class="toast-close">×</button>
    `;

    container.appendChild(toast);

    // Auto remove after 5 seconds
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s forwards';
        setTimeout(() => toast.remove(), 300);
    }, 5000);

    // Manual close
    toast.querySelector('.toast-close').addEventListener('click', () => {
        toast.style.animation = 'slideOut 0.3s forwards';
        setTimeout(() => toast.remove(), 300);
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Simple prompt for editing (can be replaced with a modal)
function prompt(title, defaultValue) {
    return window.prompt(title, defaultValue);
}

// ===================================
// Error Handling
// ===================================

window.addEventListener('error', (e) => {
    console.error('Global error:', e);
    showToast('error', 'Error', e.message);
});

window.addEventListener('unhandledrejection', (e) => {
    console.error('Unhandled promise rejection:', e);
    showToast('error', 'Error', e.reason?.message || 'An unexpected error occurred');
});
