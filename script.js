// Configuration et état de l'application
const CONFIG = {
    API_URL: 'https://api.deepseek.com/v1/chat/completions',
    DEFAULT_MODEL: 'deepseek-chat',
    DEFAULT_TEMPERATURE: 0.7,
    STORAGE_KEYS: {
        API_KEY: 'deepseek_api_key',
        MODEL: 'deepseek_model',
        TEMPERATURE: 'deepseek_temperature',
        CHAT_HISTORY: 'deepseek_chat_history'
    }
};

let chatHistory = [];
let isProcessing = false;

// Éléments DOM
const elements = {
    chatMessages: document.getElementById('chatMessages'),
    messageInput: document.getElementById('messageInput'),
    sendBtn: document.getElementById('sendBtn'),
    settingsBtn: document.getElementById('settingsBtn'),
    settingsModal: document.getElementById('settingsModal'),
    closeModal: document.getElementById('closeModal'),
    cancelBtn: document.getElementById('cancelBtn'),
    saveBtn: document.getElementById('saveBtn'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    modelSelect: document.getElementById('modelSelect'),
    temperatureInput: document.getElementById('temperatureInput'),
    temperatureValue: document.getElementById('temperatureValue')
};

// Initialisation
function init() {
    loadSettings();
    loadChatHistory();
    attachEventListeners();
    checkApiKey();
}

// Charger les paramètres depuis le localStorage
function loadSettings() {
    const apiKey = localStorage.getItem(CONFIG.STORAGE_KEYS.API_KEY) || '';
    const model = localStorage.getItem(CONFIG.STORAGE_KEYS.MODEL) || CONFIG.DEFAULT_MODEL;
    const temperature = localStorage.getItem(CONFIG.STORAGE_KEYS.TEMPERATURE) || CONFIG.DEFAULT_TEMPERATURE;

    elements.apiKeyInput.value = apiKey;
    elements.modelSelect.value = model;
    elements.temperatureInput.value = temperature;
    elements.temperatureValue.textContent = temperature;
}

// Charger l'historique des conversations
function loadChatHistory() {
    const savedHistory = localStorage.getItem(CONFIG.STORAGE_KEYS.CHAT_HISTORY);
    if (savedHistory) {
        try {
            chatHistory = JSON.parse(savedHistory);
            renderChatHistory();
        } catch (e) {
            console.error('Erreur lors du chargement de l\'historique:', e);
            chatHistory = [];
        }
    }
}

// Rendre l'historique des conversations
function renderChatHistory() {
    // Garder le message de bienvenue
    const welcomeMessage = elements.chatMessages.querySelector('.bot-message');
    elements.chatMessages.innerHTML = '';
    if (welcomeMessage) {
        elements.chatMessages.appendChild(welcomeMessage);
    }

    chatHistory.forEach(msg => {
        if (msg.role === 'user') {
            addMessage(msg.content, 'user', false);
        } else if (msg.role === 'assistant') {
            addMessage(msg.content, 'bot', false);
        }
    });
}

// Sauvegarder l'historique
function saveChatHistory() {
    try {
        localStorage.setItem(CONFIG.STORAGE_KEYS.CHAT_HISTORY, JSON.stringify(chatHistory));
    } catch (e) {
        console.error('Erreur lors de la sauvegarde de l\'historique:', e);
    }
}

// Vérifier si la clé API est configurée
function checkApiKey() {
    const apiKey = localStorage.getItem(CONFIG.STORAGE_KEYS.API_KEY);
    if (!apiKey) {
        setTimeout(() => {
            addMessage('⚠️ Veuillez configurer votre clé API DeepSeek dans les paramètres pour commencer à utiliser le chatbot.', 'bot');
        }, 1000);
    }
}

// Attacher les écouteurs d'événements
function attachEventListeners() {
    // Bouton d'envoi
    elements.sendBtn.addEventListener('click', handleSendMessage);

    // Entrée de message (Enter pour envoyer, Shift+Enter pour nouvelle ligne)
    elements.messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage();
        }
    });

    // Auto-resize du textarea
    elements.messageInput.addEventListener('input', () => {
        elements.messageInput.style.height = 'auto';
        elements.messageInput.style.height = elements.messageInput.scrollHeight + 'px';
    });

    // Modal des paramètres
    elements.settingsBtn.addEventListener('click', openSettings);
    elements.closeModal.addEventListener('click', closeSettings);
    elements.cancelBtn.addEventListener('click', closeSettings);
    elements.saveBtn.addEventListener('click', saveSettings);

    // Fermer le modal en cliquant à l'extérieur
    elements.settingsModal.addEventListener('click', (e) => {
        if (e.target === elements.settingsModal) {
            closeSettings();
        }
    });

    // Slider de température
    elements.temperatureInput.addEventListener('input', (e) => {
        elements.temperatureValue.textContent = e.target.value;
    });
}

// Ouvrir les paramètres
function openSettings() {
    elements.settingsModal.classList.add('active');
}

// Fermer les paramètres
function closeSettings() {
    elements.settingsModal.classList.remove('active');
    loadSettings(); // Recharger les paramètres en cas d'annulation
}

// Sauvegarder les paramètres
function saveSettings() {
    const apiKey = elements.apiKeyInput.value.trim();
    const model = elements.modelSelect.value;
    const temperature = elements.temperatureInput.value;

    if (!apiKey) {
        alert('Veuillez entrer une clé API valide');
        return;
    }

    localStorage.setItem(CONFIG.STORAGE_KEYS.API_KEY, apiKey);
    localStorage.setItem(CONFIG.STORAGE_KEYS.MODEL, model);
    localStorage.setItem(CONFIG.STORAGE_KEYS.TEMPERATURE, temperature);

    closeSettings();
    addMessage('✅ Paramètres sauvegardés avec succès !', 'bot');
}

// Gérer l'envoi de message
async function handleSendMessage() {
    const message = elements.messageInput.value.trim();

    if (!message || isProcessing) return;

    const apiKey = localStorage.getItem(CONFIG.STORAGE_KEYS.API_KEY);
    if (!apiKey) {
        addMessage('❌ Veuillez configurer votre clé API dans les paramètres.', 'bot');
        openSettings();
        return;
    }

    // Ajouter le message de l'utilisateur
    addMessage(message, 'user');
    elements.messageInput.value = '';
    elements.messageInput.style.height = 'auto';

    // Ajouter à l'historique
    chatHistory.push({ role: 'user', content: message });
    saveChatHistory();

    // Désactiver l'envoi pendant le traitement
    isProcessing = true;
    elements.sendBtn.disabled = true;

    // Afficher l'indicateur de saisie
    const typingIndicator = showTypingIndicator();

    try {
        const response = await sendMessageToAPI(message, apiKey);
        removeTypingIndicator(typingIndicator);

        if (response) {
            addMessage(response, 'bot');
            chatHistory.push({ role: 'assistant', content: response });
            saveChatHistory();
        }
    } catch (error) {
        removeTypingIndicator(typingIndicator);
        handleError(error);
    } finally {
        isProcessing = false;
        elements.sendBtn.disabled = false;
        elements.messageInput.focus();
    }
}

// Envoyer le message à l'API DeepSeek
async function sendMessageToAPI(message, apiKey) {
    const model = localStorage.getItem(CONFIG.STORAGE_KEYS.MODEL) || CONFIG.DEFAULT_MODEL;
    const temperature = parseFloat(localStorage.getItem(CONFIG.STORAGE_KEYS.TEMPERATURE)) || CONFIG.DEFAULT_TEMPERATURE;

    // Préparer les messages pour l'API (garder un contexte limité)
    const messages = [
        { role: 'system', content: 'Tu es FDK Assistant, un expert spécialisé en électricité et en systèmes électriques. Tu possèdes des connaissances approfondies en : installation électrique résidentielle et industrielle, normes électriques (NFC 15-100, etc.), dépannage et diagnostic de pannes électriques, conception de schémas électriques, calculs de dimensionnement (câbles, disjoncteurs, etc.), sécurité électrique, électrotechnique, automatismes et systèmes de contrôle, énergies renouvelables (panneaux solaires, etc.). Tu réponds de manière claire, précise et pédagogique en français. Tu fournis des explications techniques détaillées tout en restant accessible. Tu donnes toujours des conseils de sécurité importants quand nécessaire. IMPORTANT : Pour toute question concernant les tarifs, les factures, les abonnements, les coupures de courant, les raccordements au réseau JIRAMA, ou tout service administratif lié à la JIRAMA, tu dois rediriger le client vers le site officiel https://www.jirama.mg/ en leur indiquant qu\'ils y trouveront les informations officielles et à jour.' },
        ...chatHistory.slice(-10) // Garder les 10 derniers messages pour le contexte
    ];

    const requestBody = {
        model: model,
        messages: messages,
        temperature: temperature,
        stream: false
    };

    const response = await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `Erreur HTTP: ${response.status}`);
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || 'Désolé, je n\'ai pas pu générer de réponse.';
}

// Ajouter un message à l'interface
function addMessage(content, type, shouldScroll = true) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}-message`;

    const avatarDiv = document.createElement('div');
    avatarDiv.className = 'message-avatar';
    
    if (type === 'bot') {
        avatarDiv.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
            </svg>
        `;
    } else {
        avatarDiv.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/>
            </svg>
        `;
    }

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    
    const p = document.createElement('p');
    p.textContent = content;
    contentDiv.appendChild(p);

    messageDiv.appendChild(avatarDiv);
    messageDiv.appendChild(contentDiv);

    elements.chatMessages.appendChild(messageDiv);

    if (shouldScroll) {
        scrollToBottom();
    }
}

// Afficher l'indicateur de saisie
function showTypingIndicator() {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message bot-message';
    messageDiv.id = 'typing-indicator';

    const avatarDiv = document.createElement('div');
    avatarDiv.className = 'message-avatar';
    avatarDiv.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
            <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
        </svg>
    `;

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    
    const typingDiv = document.createElement('div');
    typingDiv.className = 'typing-indicator';
    typingDiv.innerHTML = '<span></span><span></span><span></span>';
    
    contentDiv.appendChild(typingDiv);
    messageDiv.appendChild(avatarDiv);
    messageDiv.appendChild(contentDiv);

    elements.chatMessages.appendChild(messageDiv);
    scrollToBottom();

    return messageDiv;
}

// Supprimer l'indicateur de saisie
function removeTypingIndicator(indicator) {
    if (indicator && indicator.parentNode) {
        indicator.parentNode.removeChild(indicator);
    }
}

// Gérer les erreurs
function handleError(error) {
    console.error('Erreur:', error);
    
    let errorMessage = '❌ Une erreur est survenue. ';
    
    if (error.message.includes('401') || error.message.includes('Unauthorized')) {
        errorMessage += 'Clé API invalide. Veuillez vérifier votre clé API dans les paramètres.';
    } else if (error.message.includes('429')) {
        errorMessage += 'Limite de requêtes atteinte. Veuillez réessayer plus tard.';
    } else if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
        errorMessage += 'Erreur de connexion. Vérifiez votre connexion internet.';
    } else {
        errorMessage += error.message || 'Veuillez réessayer.';
    }

    addMessage(errorMessage, 'bot');
}

// Faire défiler vers le bas
function scrollToBottom() {
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

// Démarrer l'application
document.addEventListener('DOMContentLoaded', init);
