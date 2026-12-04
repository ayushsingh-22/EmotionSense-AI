# Voice transcription for Talk

Voice chat and the chat transcription endpoint share `speechToTextGroq` in `index.js`. The service converts recordings to a compatible format when needed, transcribes speech, and cleans up temporary conversion files. The API checks the account?s voice-processing consent before accepting audio.

Talk uses chat?s shared emotion tagging and response generation after transcription. See the [caller inventory](../../../docs/REDESIGN_TALK.md) for the retired standalone voice-emotion classifiers.
