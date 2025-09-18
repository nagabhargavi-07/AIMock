import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import Webcam from 'react-webcam';
import SpeechRecognition, { useSpeechRecognition } from 'react-speech-recognition';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const MockInterview = ({ user }) => {
  const [jobs, setJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState('');
  const [interviewSession, setInterviewSession] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [questions, setQuestions] = useState([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [recordedAnswer, setRecordedAnswer] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const [interviewResults, setInterviewResults] = useState(null);
  const [isInterviewComplete, setIsInterviewComplete] = useState(false);

  const webcamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const [recordedChunks, setRecordedChunks] = useState([]);

  const {
    transcript,
    listening,
    resetTranscript,
    browserSupportsSpeechRecognition
  } = useSpeechRecognition();

  useEffect(() => {
    fetchJobs();
  }, []);

  useEffect(() => {
    if (transcript) {
      setRecordedAnswer(transcript);
    }
  }, [transcript]);

  const fetchJobs = async () => {
    try {
      const response = await axios.get(`${API}/job-descriptions?user_id=${user.uid}`);
      setJobs(response.data);
    } catch (error) {
      console.error('Error fetching jobs:', error);
    }
  };

  const startInterview = async () => {
    if (!selectedJob) return;
    
    setLoading(true);
    try {
      const response = await axios.post(`${API}/interviews/start?job_id=${selectedJob}&user_id=${user.uid}`);
      setInterviewSession(response.data);
      setQuestions(response.data.questions);
      setCurrentQuestion(0);
      setIsInterviewComplete(false);
      setInterviewResults(null);
    } catch (error) {
      console.error('Error starting interview:', error);
    } finally {
      setLoading(false);
    }
  };

  const startRecording = useCallback(() => {
    if (!browserSupportsSpeechRecognition) {
      alert('Your browser does not support speech recognition. Please use a modern browser.');
      return;
    }

    setIsRecording(true);
    resetTranscript();
    setRecordedAnswer('');
    
    // Start speech recognition
    SpeechRecognition.startListening({ continuous: true, language: 'en-US' });

    // Start video recording if enabled
    if (isVideoEnabled && webcamRef.current && webcamRef.current.stream) {
      const stream = webcamRef.current.stream;
      mediaRecorderRef.current = new MediaRecorder(stream, {
        mimeType: 'video/webm'
      });

      mediaRecorderRef.current.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) {
          setRecordedChunks((prev) => [...prev, event.data]);
        }
      });

      mediaRecorderRef.current.start();
    }
  }, [browserSupportsSpeechRecognition, resetTranscript, isVideoEnabled]);

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    
    // Stop speech recognition
    SpeechRecognition.stopListening();

    // Stop video recording
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const submitAnswer = async () => {
    if (!recordedAnswer.trim()) {
      alert('Please record your answer first.');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API}/interviews/submit-answer`, {
        session_id: interviewSession.session_id,
        question_id: questions[currentQuestion].id,
        user_answer: recordedAnswer,
        audio_transcript: transcript
      });

      setFeedback(response.data);
      
      // Move to next question or complete interview
      if (currentQuestion < questions.length - 1) {
        setTimeout(() => {
          setCurrentQuestion(currentQuestion + 1);
          setRecordedAnswer('');
          setFeedback(null);
          resetTranscript();
        }, 3000);
      } else {
        // Interview completed, fetch results
        setTimeout(() => {
          fetchInterviewResults();
        }, 3000);
      }
    } catch (error) {
      console.error('Error submitting answer:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchInterviewResults = async () => {
    try {
      const response = await axios.get(`${API}/interviews/${interviewSession.session_id}/results`);
      setInterviewResults(response.data);
      setIsInterviewComplete(true);
    } catch (error) {
      console.error('Error fetching results:', error);
    }
  };

  const restartInterview = () => {
    setInterviewSession(null);
    setCurrentQuestion(0);
    setQuestions([]);
    setRecordedAnswer('');
    setFeedback(null);
    setInterviewResults(null);
    setIsInterviewComplete(false);
    resetTranscript();
  };

  if (!browserSupportsSpeechRecognition) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="text-center py-12">
            <div className="text-6xl mb-4">🎤</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Speech Recognition Not Supported</h3>
            <p className="text-gray-600">Your browser doesn't support speech recognition. Please use Chrome, Firefox, or Safari.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isInterviewComplete && interviewResults) {
    return (
      <div className="p-6 space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-900">Interview Complete! 🎉</h1>
          <p className="text-gray-600">Here's your performance analysis</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-3xl font-bold text-blue-600">
                {Math.round(interviewResults.avg_confidence * 100)}%
              </div>
              <p className="text-gray-600">Confidence</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-3xl font-bold text-green-600">
                {Math.round(interviewResults.avg_clarity * 100)}%
              </div>
              <p className="text-gray-600">Clarity</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-3xl font-bold text-orange-600">
                {Math.round(interviewResults.avg_technical_accuracy * 100)}%
              </div>
              <p className="text-gray-600">Technical Accuracy</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Overall Score: {Math.round(interviewResults.overall_score * 100)}%</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700 mb-4">{interviewResults.overall_feedback}</p>
            <Button onClick={restartInterview} className="bg-indigo-600 hover:bg-indigo-700">
              Start New Interview
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (interviewSession) {
    const question = questions[currentQuestion];
    
    return (
      <div className="p-6 space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Mock Interview</h1>
            <p className="text-gray-600">Question {currentQuestion + 1} of {questions.length}</p>
          </div>
          <div className="text-right">
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div 
                className="bg-indigo-600 h-2 rounded-full transition-all duration-300" 
                style={{ width: `${((currentQuestion + 1) / questions.length) * 100}%` }}
              ></div>
            </div>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl text-indigo-700">
              📝 {question?.category.charAt(0).toUpperCase() + question?.category.slice(1)} Question
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg text-gray-800 font-medium">{question?.question}</p>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Video Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>📹 Video Recording</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsVideoEnabled(!isVideoEnabled)}
                >
                  {isVideoEnabled ? 'Disable Video' : 'Enable Video'}
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isVideoEnabled ? (
                <div className="relative">
                  <Webcam
                    ref={webcamRef}
                    audio={true}
                    width="100%"
                    height="auto"
                    screenshotFormat="image/jpeg"
                    className="rounded-lg"
                  />
                  {isRecording && (
                    <div className="absolute top-4 left-4 bg-red-500 text-white px-3 py-1 rounded-full text-sm font-medium flex items-center">
                      <div className="w-2 h-2 bg-white rounded-full mr-2 animate-pulse"></div>
                      Recording
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-gray-100 rounded-lg h-48 flex items-center justify-center">
                  <p className="text-gray-500">Video disabled</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Audio Recording Section */}
          <Card>
            <CardHeader>
              <CardTitle>🎤 Audio Recording</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-gray-50 rounded-lg min-h-32">
                <p className="text-sm text-gray-600 mb-2">Your answer (live transcript):</p>
                <p className="text-gray-800">
                  {recordedAnswer || (listening ? 'Listening...' : 'Click "Start Recording" to begin')}
                </p>
              </div>

              <div className="flex space-x-3">
                {!isRecording ? (
                  <Button
                    onClick={startRecording}
                    className="bg-green-600 hover:bg-green-700 flex-1"
                  >
                    🎤 Start Recording
                  </Button>
                ) : (
                  <Button
                    onClick={stopRecording}
                    variant="destructive"
                    className="flex-1"
                  >
                    ⏹️ Stop Recording
                  </Button>
                )}
              </div>

              {recordedAnswer && !isRecording && (
                <Button
                  onClick={submitAnswer}
                  disabled={loading}
                  className="w-full bg-indigo-600 hover:bg-indigo-700"
                >
                  {loading ? 'Analyzing...' : 'Submit Answer & Continue'}
                </Button>
              )}
            </CardContent>
          </Card>
        </div>

        {feedback && (
          <Card className="border-green-200 bg-green-50">
            <CardHeader>
              <CardTitle className="text-green-800">✅ Answer Feedback</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="text-center">
                  <p className="text-2xl font-bold text-blue-600">
                    {Math.round(feedback.confidence_score * 100)}%
                  </p>
                  <p className="text-sm text-gray-600">Confidence</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-green-600">
                    {Math.round(feedback.clarity_score * 100)}%
                  </p>
                  <p className="text-sm text-gray-600">Clarity</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-orange-600">
                    {Math.round(feedback.technical_accuracy * 100)}%
                  </p>
                  <p className="text-sm text-gray-600">Technical Accuracy</p>
                </div>
              </div>
              <p className="text-green-800">{feedback.feedback}</p>
              {currentQuestion < questions.length - 1 && (
                <p className="text-sm text-gray-600 mt-2">Moving to next question in 3 seconds...</p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Mock Interview</h1>
        <p className="text-gray-600">Practice interviews with AI-powered analysis</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>🎯 Select Job Position</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700">Choose a job description:</label>
            <Select value={selectedJob} onValueChange={setSelectedJob}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select a job position" />
              </SelectTrigger>
              <SelectContent>
                {jobs.map((job) => (
                  <SelectItem key={job.id} value={job.id}>
                    {job.title} at {job.company} ({job.difficulty})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedJob && (
            <div className="p-4 bg-blue-50 rounded-lg">
              <h3 className="font-semibold text-blue-900 mb-2">Interview Features:</h3>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>✓ Real-time video and audio recording</li>
                <li>✓ AI-powered speech-to-text conversion</li>
                <li>✓ Instant feedback on confidence, clarity, and technical accuracy</li>
                <li>✓ Questions tailored to your selected job position</li>
                <li>✓ Comprehensive performance analysis</li>
              </ul>
            </div>
          )}

          <Button
            onClick={startInterview}
            disabled={!selectedJob || loading}
            className="w-full bg-indigo-600 hover:bg-indigo-700"
          >
            {loading ? 'Starting Interview...' : 'Start Mock Interview'}
          </Button>
        </CardContent>
      </Card>

      {jobs.length === 0 && (
        <Card>
          <CardContent className="text-center py-12">
            <div className="text-6xl mb-4">📋</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No Job Descriptions Found</h3>
            <p className="text-gray-600 mb-4">Create a job description first to start practicing interviews</p>
            <Button className="bg-indigo-600 hover:bg-indigo-700">
              Add Job Description
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default MockInterview;