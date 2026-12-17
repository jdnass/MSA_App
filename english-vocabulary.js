/* Optional Al-Kitaab Part 1 English endings; recordings are generated once. */
function englishVocabularyEnabled(){return false;}
function englishVocabularySource(word){return word.collectionId==='alkitaab1'?window.MOSA_ENGLISH_AUDIO?.[String(word.en||'').trim()]:null;}
function englishVocabularyOption(){return '';}
function toggleEnglishVocabulary(){stopAudio();stopListening();localStorage.setItem('msa-english-ending',String(!englishVocabularyEnabled()));state.lastAutoKey=null;if(listeningSheetOpen)openListeningSheet();else openSheet();}
// Repetition and optional English belong only to the audio playbook.
function playVocabulary(word){playArabic(word);}
