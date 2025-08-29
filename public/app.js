// Tab switching functionality
function switchTab(tabName) {
    // Hide all tab panes
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.remove('active');
    });
    
    // Remove active class from all tab buttons
    document.querySelectorAll('.tab-button').forEach(button => {
        button.classList.remove('active');
    });
    
    // Show selected tab pane
    document.getElementById(tabName + '-tab').classList.add('active');
    
    // Add active class to clicked button
    event.target.classList.add('active');
    
    // Hide analysis result when switching tabs
    document.getElementById('analysisResult').style.display = 'none';
}

function switchTabByName(tabName) {
    // Hide all tab panes
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.remove('active');
    });
    
    // Remove active class from all tab buttons
    document.querySelectorAll('.tab-button').forEach(button => {
        button.classList.remove('active');
    });
    
    // Show selected tab pane
    document.getElementById(tabName + '-tab').classList.add('active');
    
    // Add active class to selected tab button
    document.querySelectorAll('.tab-button').forEach((button, index) => {
        if ((tabName === 'analyze' && index === 0) || (tabName === 'result' && index === 1)) {
            button.classList.add('active');
        }
    });
}

// Form elements
const analyzeForm = document.getElementById('analyzeForm');
const submitBtn = document.getElementById('submitBtn');
const analyzeResultDiv = document.getElementById('analyzeResult');

const resultForm = document.getElementById('resultForm');
const resultBtn = document.getElementById('resultBtn');
const resultResultDiv = document.getElementById('resultResult');

const analysisDiv = document.getElementById('analysisResult');

let analysisId = null;
let pollInterval = null;

// Analyze form submission
analyzeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const url = document.getElementById('youtubeUrl').value;
    if (!url) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Analyzing...';
    showResult(analyzeResultDiv, 'loading', 'Starting analysis...');
    analysisDiv.style.display = 'none';

    try {
        const response = await fetch('/analyze', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url }),
        });

        const data = await response.json();

        if (response.ok) {
            analysisId = data.analysisId;
            showResult(analyzeResultDiv, 'success', 
                `Analysis started! <br><strong>Analysis ID:</strong> ${analysisId}<br>
                <small>You can use this ID in the "Get Results" tab to check progress.</small>`);
            
            // Auto-switch to result tab and fill in the ID
            setTimeout(() => {
                document.getElementById('analysisId').value = analysisId;
                switchTabByName('result');
            }, 2000);
            
            pollForResults();
        } else {
            throw new Error(data.error?.message || 'Analysis failed');
        }
    } catch (error) {
        showResult(analyzeResultDiv, 'error', `Error: ${error.message}`);
        resetAnalyzeForm();
    }
});

// Result form submission
resultForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const id = document.getElementById('analysisId').value;
    if (!id) return;

    resultBtn.disabled = true;
    resultBtn.textContent = 'Fetching...';
    showResult(resultResultDiv, 'loading', 'Fetching results...');
    analysisDiv.style.display = 'none';

    try {
        const response = await fetch(`/result/${id}`);
        const data = await response.json();

        if (response.ok) {
            if (data.status === 'completed') {
                showResult(resultResultDiv, 'success', 'Analysis completed!');
                displayAnalysisResult(data);
            } else if (data.status === 'failed') {
                showResult(resultResultDiv, 'error', `Analysis failed: ${data.error || 'Unknown error'}`);
            } else {
                showResult(resultResultDiv, 'info', 'Analysis is still in progress...');
                // Start polling if it's our current analysis
                if (id === analysisId) {
                    pollForResults();
                }
            }
        } else {
            throw new Error(data.error?.message || 'Failed to fetch results');
        }
    } catch (error) {
        showResult(resultResultDiv, 'error', `Error: ${error.message}`);
    } finally {
        resetResultForm();
    }
});

function showResult(container, type, message) {
    container.className = `result ${type}`;
    container.innerHTML = message;
    container.style.display = 'block';
}

function resetAnalyzeForm() {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Analyze Video';
    if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
    }
}

function resetResultForm() {
    resultBtn.disabled = false;
    resultBtn.textContent = 'Get Results';
}

async function pollForResults() {
    if (!analysisId) return;

    try {
        const response = await fetch(`/result/${analysisId}`);
        const data = await response.json();

        if (data.status === 'completed') {
            showResult(analyzeResultDiv, 'success', 'Analysis completed!');
            displayAnalysisResult(data);
            resetAnalyzeForm();
        } else if (data.status === 'failed') {
            showResult(analyzeResultDiv, 'error', `Analysis failed: ${data.error || 'Unknown error'}`);
            resetAnalyzeForm();
        } else {
            // Still processing, continue polling
            showResult(analyzeResultDiv, 'loading', 'Analysis in progress... Please wait.');
            setTimeout(pollForResults, 3000); // Poll every 3 seconds
        }
    } catch (error) {
        showResult(analyzeResultDiv, 'error', `Error checking results: ${error.message}`);
        resetAnalyzeForm();
    }
}

function displayAnalysisResult(data) {
    let html = `
        <h3>Analysis Results</h3>
        <div class="stats">
            <div class="stat-card">
                <div class="stat-value">${data.status}</div>
                <div class="stat-label">Status</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${new Date(data.timestamp).toLocaleDateString()}</div>
                <div class="stat-label">Analysis Date</div>
            </div>
        </div>
        
        <p><strong>Video URL:</strong> <a href="${data.url}" target="_blank">${data.url}</a></p>
    `;

    if (data.screenshot) {
        html += `
            <div>
                <strong>Screenshot:</strong><br>
                <img src="${data.screenshot}" alt="Video Screenshot" class="screenshot">
            </div>
        `;
    }

    if (data.transcript) {
        const transcript = data.transcript;
        const totalSentences = transcript.sentences?.length || 0;
        const avgAI = totalSentences > 0 ? 
            (transcript.sentences.reduce((sum, s) => sum + (s.ai_probability || 0), 0) / totalSentences * 100).toFixed(1) : 0;
        const speakers = new Set(transcript.sentences?.map(s => s.speaker).filter(Boolean)).size;

        html += `
            <div class="stats">
                <div class="stat-card">
                    <div class="stat-value">${transcript.language_code || 'N/A'}</div>
                    <div class="stat-label">Language</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${totalSentences}</div>
                    <div class="stat-label">Sentences</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${speakers}</div>
                    <div class="stat-label">Speakers</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${avgAI}%</div>
                    <div class="stat-label">Avg AI Probability</div>
                </div>
            </div>
            
            <div>
                <strong>Full Transcript:</strong>
                <p style="background: #f8f9fa; padding: 15px; border-radius: 5px; margin: 10px 0;">${transcript.text}</p>
                
                <strong>Sentences with AI Analysis:</strong>
                <div>
        `;

        if (transcript.sentences) {
            transcript.sentences.forEach((sentence, index) => {
                const aiProbability = sentence.ai_probability !== null ? 
                    (sentence.ai_probability * 100).toFixed(1) : 'N/A';
                
                let aiClass = 'ai-low';
                if (sentence.ai_probability > 0.6) aiClass = 'ai-high';
                else if (sentence.ai_probability > 0.3) aiClass = 'ai-medium';
                
                html += `
                    <div class="transcript-segment">
                        <div class="speaker">${sentence.speaker || 'Unknown Speaker'} (${sentence.start_time}s - ${sentence.end_time}s)</div>
                        <div style="margin: 8px 0;">${sentence.text}</div>
                        <div class="ai-probability ${aiClass}">AI Probability: ${aiProbability}%</div>
                    </div>
                `;
            });
        }

        html += '</div></div>';
    }

    analysisDiv.innerHTML = html;
    analysisDiv.style.display = 'block';
}

// Add event listeners for tab buttons when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    // Add click event listeners to tab buttons
    document.querySelectorAll('.tab-button').forEach((button, index) => {
        button.addEventListener('click', function() {
            const tabName = index === 0 ? 'analyze' : 'result';
            switchTab(tabName);
        });
    });
    
    // Make switchTab function available globally for any inline usage
    window.switchTab = switchTab;
});
