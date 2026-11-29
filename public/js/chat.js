import { sendChatApi } from './api.js';
import { MAX_CHAT_TURNS, MESSAGES_PER_TURN, MIN_CHAT_QUESTION_LENGTH } from './constants.js';

/**
 * Initializes the follow-up Q&A chat panel with a 6-turn sliding context window.
 * @param {object} params
 * @param {Function} params.getContext
 * @param {Function} params.getLanguage
 * @returns {void}
 */
export function initChat({ getContext, getLanguage }) {
  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');
  const chatSendBtn = document.getElementById('chat-send-btn');
  const chatLog = document.getElementById('chat-log');
  const chatError = document.getElementById('chat-error');
  const turnCounter = document.getElementById('chat-turn-counter');

  /** @type {Array<{ role: 'user' | 'assistant', content: string }>} */
  let history = [];
  const maxMessages = MAX_CHAT_TURNS * MESSAGES_PER_TURN;

  function updateCounter() {
    const turns = Math.min(MAX_CHAT_TURNS, Math.floor(history.length / MESSAGES_PER_TURN));
    turnCounter.textContent = `Context: ${turns} / ${MAX_CHAT_TURNS} turns`;
  }

  function appendMessage(role, text) {
    const empty = chatLog.querySelector('.empty-state');
    if (empty) empty.remove();

    const bubble = document.createElement('div');
    bubble.className = `chat-msg ${role === 'user' ? 'chat-user' : 'chat-assistant'}`;
    bubble.textContent = text;
    chatLog.appendChild(bubble);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  chatForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    chatError.hidden = true;

    const message = chatInput.value.trim();
    if (message.length < MIN_CHAT_QUESTION_LENGTH) {
      chatError.textContent = 'Please type a short question before sending.';
      chatError.hidden = false;
      return;
    }

    const recentHistory = history.slice(-maxMessages);
    appendMessage('user', message);
    chatInput.value = '';
    chatSendBtn.disabled = true;
    chatSendBtn.textContent = 'Thinking…';

    try {
      const response = await sendChatApi({
        message,
        language: getLanguage(),
        context: getContext(),
        history: recentHistory,
      });

      const replyText = response.reply || 'No reply received.';
      appendMessage('assistant', replyText);

      history = [
        ...recentHistory,
        { role: 'user', content: message },
        { role: 'assistant', content: replyText },
      ].slice(-maxMessages);
      updateCounter();
    } catch (error) {
      chatError.textContent = error.message || 'Could not reach the assistant right now.';
      chatError.hidden = false;
    } finally {
      chatSendBtn.disabled = false;
      chatSendBtn.textContent = 'Ask';
    }
  });

  updateCounter();
}
