import websim from 'websim';

const startButton = document.getElementById('startButton');
const stopButton = document.getElementById('stopButton');
const languageSelect = document.getElementById('languageSelect');
const transcriptDiv = document.getElementById('transcript');
const translationDiv = document.getElementById('translation');
const playButton = document.getElementById('playButton');

// Check for Web Speech API compatibility
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let finalTranscript = '';
let audioContext = null; // For Web Audio API playback

// Replace with the actual path or asset name of your voice sample file
// You'll need to create this asset or provide the URL.
// For this example, we'll assume an asset named 'my-voice-sample.wav' exists.
const VOICE_SAMPLE_URL = './my-voice-sample.mp3'; // Updated to use the .mp3 asset

if (!SpeechRecognition) {
  alert('Your browser does not support the Web Speech API. Please try Chrome or Edge.');
  startButton.disabled = true;
} else {
  recognition = new SpeechRecognition();
  recognition.continuous = false; // Stop after a pause
  recognition.interimResults = true; // Get results while speaking
  recognition.lang = 'en-US'; // Set source language (can be dynamic later)

  recognition.onstart = () => {
    startButton.disabled = true;
    stopButton.disabled = false;
    transcriptDiv.textContent = 'Listening...';
    translationDiv.textContent = '';
    playButton.disabled = true;
    finalTranscript = '';
  };

  recognition.onresult = (event) => {
    let interimTranscript = '';
    for (let i = event.resultIndex; i < event.results.length; ++i) {
      if (event.results[i].isFinal) {
        finalTranscript += event.results[i][0].transcript;
      } else {
        interimTranscript += event.results[i][0].transcript;
      }
    }
    // Display final transcript accumulated so far plus current interim result
    transcriptDiv.textContent = finalTranscript + interimTranscript;
  };

  recognition.onend = async () => {
    startButton.disabled = false;
    stopButton.disabled = true;

    // Display the final accumulated transcript
    transcriptDiv.textContent = finalTranscript || 'No speech recognized.';

    if (finalTranscript.trim() === '') {
      translationDiv.textContent = 'Nothing to translate.';
      return;
    }

    translationDiv.textContent = 'Translating...';

    const targetLanguage = languageSelect.value;

    try {
      // Use LLM for translation
      const completion = await websim.chat.completions.create({
        messages: [
          {
            role: "system",
            content: `Translate the following English text into the language code "${targetLanguage}". Provide only the translated text, with no extra formatting or introductory phrases.`,
          },
          {
            role: "user",
            content: finalTranscript,
          },
        ],
      });

      const translatedText = completion.content.trim();
      translationDiv.textContent = translatedText;

      // Use TTS for synthesized speech with voice cloning
      translationDiv.textContent += '\nGenerating speech...';
      const ttsResult = await websim.textToSpeech({
        text: translatedText,
        voice_sample: VOICE_SAMPLE_URL, // Use the updated voice sample URL
      });

      if (ttsResult && ttsResult.url) {
        playButton.dataset.audioUrl = ttsResult.url;
        playButton.disabled = false;
        translationDiv.textContent = translatedText; // Remove 'Generating speech...'
      } else {
         translationDiv.textContent = translatedText + '\nFailed to generate speech.';
      }
    } catch (error) {
      console.error('Translation or TTS failed:', error);
      translationDiv.textContent = 'Error occurred during translation or speech generation.';
    }
  };

  recognition.onerror = (event) => {
    console.error('Speech recognition error:', event.error);
    transcriptDiv.textContent = 'Error: ' + event.error;
    startButton.disabled = false; // Re-enable start button
    stopButton.disabled = true; // Disable stop button
    playButton.disabled = true; // Disable play button
  };

  startButton.addEventListener('click', () => {
    try {
        recognition.start();
    } catch (e) {
        console.error('Speech recognition start error:', e);
        // Provide a more informative message in the UI
        transcriptDiv.textContent = `Error starting recognition: ${e.message}. Please ensure you have granted microphone permissions for this site and that your microphone is not being used by another application.`;
        // Reset button states as if recognition didn't start successfully
        startButton.disabled = false; // Keep start button enabled
        stopButton.disabled = true; // Keep stop button disabled
        playButton.disabled = true; // Keep play button disabled
    }
  });

  stopButton.addEventListener('click', () => {
    recognition.stop();
  });

  playButton.addEventListener('click', async () => {
    const audioUrl = playButton.dataset.audioUrl;
    if (audioUrl) {
      try {
        // Use Web Audio API to play
        if (!audioContext) {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }

        const response = await fetch(audioUrl);
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

        const source = audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContext.destination);
        source.start(0); // Play immediately

        // Optional: Add visual feedback when playing
        playButton.textContent = 'Playing...';
        playButton.disabled = true; // Disable button while playing
        source.onended = () => {
            playButton.textContent = 'Play Translation';
            playButton.disabled = false; // Re-enable after playing
        };

      } catch (error) {
        console.error('Error playing audio:', error);
        playButton.textContent = 'Error playing'; // Reset button text on error
        playButton.disabled = false; // Re-enable in case of error
      }
    }
  });
}