import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import Webcam from 'react-webcam';
import Peer from 'simple-peer';
import io from 'socket.io-client';
import SpeechRecognition, { useSpeechRecognition } from 'react-speech-recognition';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const GroupDiscussion = ({ user }) => {
  const [socket, setSocket] = useState(null);
  const [roomCode, setRoomCode] = useState('');
  const [currentRoom, setCurrentRoom] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [topic, setTopic] = useState('');
  const [maxParticipants, setMaxParticipants] = useState(4);
  const [isInRoom, setIsInRoom] = useState(false);
  const [peers, setPeers] = useState([]);
  const [peersRef, setPeersRef] = useState([]);
  const [userVideo, setUserVideo] = useState(null);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [messages, setMessages] = useState([]);
  const [currentMessage, setCurrentMessage] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [discussionStarted, setDiscussionStarted] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const webcamRef = useRef(null);
  const messagesEndRef = useRef(null);
  
  const {
    transcript,
    listening,
    resetTranscript,
    browserSupportsSpeechRecognition
  } = useSpeechRecognition();

  useEffect(() => {
    // Initialize WebSocket connection
    const newSocket = io(BACKEND_URL);
    setSocket(newSocket);

    return () => {
      if (newSocket) newSocket.close();
    };
  }, []);

  useEffect(() => {
    if (socket) {
      socket.on('user-joined', ({ userId, signal }) => {
        const peer = addPeer(signal, userId);
        peersRef.current.push({
          peerID: userId,
          peer
        });
        setPeers(users => [...users, peer]);
      });

      socket.on('user-left', (userId) => {
        const peerObj = peersRef.current.find(p => p.peerID === userId);
        if (peerObj) {
          peerObj.peer.destroy();
        }
        const peers = peersRef.current.filter(p => p.peerID !== userId);
        peersRef.current = peers;
        setPeers(peers.map(p => p.peer));
      });

      socket.on('receiving-returned-signal', ({ signal, id }) => {
        const item = peersRef.current.find(p => p.peerID === id);
        if (item) {
          item.peer.signal(signal);
        }
      });

      socket.on('message', (message) => {
        setMessages(prev => [...prev, message]);
      });

      socket.on('discussion-feedback', (feedbackData) => {
        setFeedback(feedbackData);
      });
    }
  }, [socket]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (transcript && isRecording && discussionStarted) {
      // Send speech to server for analysis
      sendSpeechForAnalysis(transcript);
    }
  }, [transcript, isRecording, discussionStarted]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const createPeer = (userToSignal, callerID, stream) => {
    const peer = new Peer({
      initiator: true,
      trickle: false,
      stream,
    });

    peer.on('signal', signal => {
      socket.emit('sending-signal', { userToSignal, callerID, signal });
    });

    return peer;
  };

  const addPeer = (incomingSignal, callerID) => {
    const peer = new Peer({
      initiator: false,
      trickle: false,
      stream: userVideo,
    });

    peer.on('signal', signal => {
      socket.emit('returning-signal', { signal, callerID });
    });

    peer.signal(incomingSignal);

    return peer;
  };

  const getUserMedia = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: isVideoEnabled,
        audio: isAudioEnabled
      });
      setUserVideo(stream);
      if (webcamRef.current) {
        webcamRef.current.srcObject = stream;
      }
      return stream;
    } catch (error) {
      console.error('Error accessing media devices:', error);
      return null;
    }
  };

  const createRoom = async () => {
    if (!topic.trim()) {
      alert('Please enter a discussion topic.');
      return;
    }

    try {
      setIsCreatingRoom(true);
      const response = await axios.post(`${API}/group-discussions/create`, {
        topic: topic.trim(),
        max_participants: maxParticipants,
        creator_id: user.uid
      });

      setCurrentRoom(response.data);
      setRoomCode(response.data.room_code);
      setIsInRoom(true);
      
      // Get user media and join room
      const stream = await getUserMedia();
      if (stream && socket) {
        socket.emit('join-room', response.data.room_id, user.uid);
      }
    } catch (error) {
      console.error('Error creating room:', error);
      alert('Error creating room. Please try again.');
    } finally {
      setIsCreatingRoom(false);
    }
  };

  const joinRoom = async () => {
    if (!roomCode.trim()) {
      alert('Please enter a room code.');
      return;
    }

    try {
      const response = await axios.post(`${API}/group-discussions/join`, {
        room_code: roomCode.trim(),
        user_id: user.uid
      });

      setCurrentRoom(response.data);
      setIsInRoom(true);
      setTopic(response.data.topic);
      
      // Get user media and join room
      const stream = await getUserMedia();
      if (stream && socket) {
        socket.emit('join-room', response.data.room_id, user.uid);
        
        // Get all users in room and create peer connections
        socket.emit('get-users-in-room', response.data.room_id);
        socket.on('all-users', users => {
          const peers = [];
          users.forEach(userID => {
            const peer = createPeer(userID, socket.id, stream);
            peersRef.current.push({
              peerID: userID,
              peer
            });
            peers.push(peer);
          });
          setPeers(peers);
        });
      }
    } catch (error) {
      console.error('Error joining room:', error);
      alert('Error joining room. Please check the room code.');
    }
  };

  const leaveRoom = () => {
    if (socket && currentRoom) {
      socket.emit('leave-room', currentRoom.room_id);
    }
    
    // Stop user media
    if (userVideo) {
      userVideo.getTracks().forEach(track => track.stop());
      setUserVideo(null);
    }

    // Close all peer connections
    peersRef.current.forEach(({ peer }) => peer.destroy());
    peersRef.current = [];
    setPeers([]);

    setIsInRoom(false);
    setCurrentRoom(null);
    setRoomCode('');
    setMessages([]);
    setDiscussionStarted(false);
    setFeedback(null);
    resetTranscript();
  };

  const toggleVideo = () => {
    if (userVideo) {
      userVideo.getVideoTracks()[0].enabled = !isVideoEnabled;
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  const toggleAudio = () => {
    if (userVideo) {
      userVideo.getAudioTracks()[0].enabled = !isAudioEnabled;
      setIsAudioEnabled(!isAudioEnabled);
    }
  };

  const startRecording = () => {
    if (!browserSupportsSpeechRecognition) {
      alert('Speech recognition not supported in your browser.');
      return;
    }

    setIsRecording(true);
    resetTranscript();
    SpeechRecognition.startListening({ continuous: true, language: 'en-US' });
  };

  const stopRecording = () => {
    setIsRecording(false);
    SpeechRecognition.stopListening();
    
    if (transcript.trim()) {
      sendMessage(transcript.trim());
    }
  };

  const sendMessage = (messageText = currentMessage) => {
    if (!messageText.trim()) return;

    const message = {
      id: Date.now(),
      user: user.email,
      userId: user.uid,
      text: messageText.trim(),
      timestamp: new Date().toISOString(),
      type: 'text'
    };

    if (socket && currentRoom) {
      socket.emit('send-message', currentRoom.room_id, message);
    }

    setCurrentMessage('');
  };

  const sendSpeechForAnalysis = (speechText) => {
    if (!speechText.trim() || !currentRoom) return;

    const speechMessage = {
      type: 'speech',
      user_id: user.uid,
      text: speechText,
      topic: topic,
      room_id: currentRoom.room_id
    };

    if (socket) {
      socket.emit('analyze-speech', speechMessage);
    }
  };

  const startDiscussion = () => {
    setDiscussionStarted(true);
    if (socket && currentRoom) {
      socket.emit('start-discussion', currentRoom.room_id);
    }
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

  if (isInRoom && currentRoom) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Group Discussion</h1>
            <p className="text-gray-600">Room: {currentRoom.room_code} | Topic: {topic}</p>
          </div>
          <Button variant="destructive" onClick={leaveRoom}>
            Leave Room
          </Button>
        </div>

        {!discussionStarted && (
          <Card className="border-blue-200 bg-blue-50">
            <CardContent className="p-6 text-center">
              <h3 className="text-lg font-semibold text-blue-900 mb-2">Ready to Start Discussion?</h3>
              <p className="text-blue-700 mb-4">
                Once you start, participants can practice their discussion skills with real-time feedback.
              </p>
              <Button onClick={startDiscussion} className="bg-blue-600 hover:bg-blue-700">
                Start Discussion
              </Button>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Video Grid */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>📹 Video Conference</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* User's own video */}
                  <div className="relative">
                    <div className="bg-gray-900 rounded-lg overflow-hidden aspect-video">
                      {isVideoEnabled ? (
                        <Webcam
                          ref={webcamRef}
                          audio={false}
                          width="100%"
                          height="100%"
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gray-800">
                          <div className="text-center text-white">
                            <div className="text-4xl mb-2">👤</div>
                            <p className="text-sm">Video Off</p>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="absolute bottom-2 left-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-sm">
                      You
                      {isRecording && (
                        <span className="ml-2 text-red-400">● Recording</span>
                      )}
                    </div>
                  </div>

                  {/* Other participants' videos */}
                  {peers.map((peer, index) => (
                    <Video key={index} peer={peer} />
                  ))}

                  {/* Empty slots */}
                  {Array.from({ length: Math.max(0, maxParticipants - peers.length - 1) }).map((_, index) => (
                    <div key={`empty-${index}`} className="bg-gray-200 rounded-lg aspect-video flex items-center justify-center">
                      <div className="text-center text-gray-500">
                        <div className="text-3xl mb-2">👤</div>
                        <p className="text-sm">Waiting for participant</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Controls */}
                <div className="flex justify-center space-x-4 mt-4">
                  <Button
                    variant={isVideoEnabled ? "default" : "secondary"}
                    onClick={toggleVideo}
                    size="sm"
                  >
                    {isVideoEnabled ? '📹' : '📹'} Video
                  </Button>
                  <Button
                    variant={isAudioEnabled ? "default" : "secondary"}
                    onClick={toggleAudio}
                    size="sm"
                  >
                    {isAudioEnabled ? '🎤' : '🔇'} Audio
                  </Button>
                  {discussionStarted && (
                    <Button
                      variant={isRecording ? "destructive" : "default"}
                      onClick={isRecording ? stopRecording : startRecording}
                      size="sm"
                    >
                      {isRecording ? '⏹️ Stop' : '🎤 Record'}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Chat & Discussion Panel */}
          <div className="space-y-6">
            {/* Discussion Topic */}
            <Card>
              <CardHeader>
                <CardTitle>💭 Discussion Topic</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700">{topic}</p>
              </CardContent>
            </Card>

            {/* Speech Recognition */}
            {discussionStarted && (
              <Card>
                <CardHeader>
                  <CardTitle>🗣️ Live Speech</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="p-3 bg-gray-50 rounded-lg min-h-20">
                    <p className="text-sm text-gray-600 mb-1">Live transcript:</p>
                    <p className="text-gray-800">
                      {listening ? (transcript || 'Listening...') : 'Click "Record" to start speaking'}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Real-time Feedback */}
            {feedback && discussionStarted && (
              <Card className="border-green-200 bg-green-50">
                <CardHeader>
                  <CardTitle className="text-green-800">📊 Your Performance</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm">Confidence:</span>
                      <span className="text-sm font-medium">{Math.round(feedback.confidence * 100)}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Clarity:</span>
                      <span className="text-sm font-medium">{Math.round(feedback.clarity * 100)}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Relevance:</span>
                      <span className="text-sm font-medium">{Math.round((feedback.relevance || 0.7) * 100)}%</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Chat Messages */}
            <Card>
              <CardHeader>
                <CardTitle>💬 Chat</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64 overflow-y-auto border rounded-lg p-3 mb-3">
                  {messages.map((message) => (
                    <div key={message.id} className="mb-2">
                      <div className="text-xs text-gray-500">{message.user}</div>
                      <div className="text-sm">{message.text}</div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
                <div className="flex space-x-2">
                  <Input
                    value={currentMessage}
                    onChange={(e) => setCurrentMessage(e.target.value)}
                    placeholder="Type a message..."
                    onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                  />
                  <Button onClick={() => sendMessage()} size="sm">
                    Send
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Group Discussion</h1>
        <p className="text-gray-600">Practice group discussions with peers in real-time</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Create Room */}
        <Card>
          <CardHeader>
            <CardTitle>🚀 Create New Room</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="topic">Discussion Topic</Label>
              <Textarea
                id="topic"
                placeholder="Enter the discussion topic here..."
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="maxParticipants">Maximum Participants</Label>
              <select
                id="maxParticipants"
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
                className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md"
              >
                <option value={2}>2 participants</option>
                <option value={3}>3 participants</option>
                <option value={4}>4 participants</option>
                <option value={5}>5 participants</option>
                <option value={6}>6 participants</option>
              </select>
            </div>
            <Button
              onClick={createRoom}
              disabled={isCreatingRoom}
              className="w-full bg-indigo-600 hover:bg-indigo-700"
            >
              {isCreatingRoom ? 'Creating Room...' : 'Create Room'}
            </Button>
          </CardContent>
        </Card>

        {/* Join Room */}
        <Card>
          <CardHeader>
            <CardTitle>🔗 Join Existing Room</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="roomCode">Room Code</Label>
              <Input
                id="roomCode"
                placeholder="Enter room code..."
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
              />
            </div>
            <div className="p-4 bg-blue-50 rounded-lg">
              <h3 className="font-semibold text-blue-900 mb-2">Features:</h3>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>✓ Real-time video and audio communication</li>
                <li>✓ Speech-to-text with live feedback</li>
                <li>✓ Performance analysis (confidence, clarity)</li>
                <li>✓ Chat functionality</li>
                <li>✓ Structured discussion format</li>
              </ul>
            </div>
            <Button
              onClick={joinRoom}
              className="w-full bg-green-600 hover:bg-green-700"
            >
              Join Room
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Info Card */}
      <Card>
        <CardHeader>
          <CardTitle>ℹ️ How Group Discussions Work</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center">
              <div className="text-4xl mb-2">1️⃣</div>
              <h3 className="font-semibold mb-1">Create or Join</h3>
              <p className="text-sm text-gray-600">Create a new room with a topic or join an existing room with a code</p>
            </div>
            <div className="text-center">
              <div className="text-4xl mb-2">2️⃣</div>
              <h3 className="font-semibold mb-1">Discuss & Practice</h3>
              <p className="text-sm text-gray-600">Engage in discussions with video/audio while getting real-time feedback</p>
            </div>
            <div className="text-center">
              <div className="text-4xl mb-2">3️⃣</div>
              <h3 className="font-semibold mb-1">Get Feedback</h3>
              <p className="text-sm text-gray-600">Receive performance analysis on clarity, confidence, and participation</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

// Video component for displaying peer videos
const Video = ({ peer }) => {
  const ref = useRef();

  useEffect(() => {
    peer.on('stream', stream => {
      ref.current.srcObject = stream;
    });
  }, [peer]);

  return (
    <div className="relative">
      <video 
        ref={ref} 
        autoPlay 
        playsInline
        className="w-full h-full object-cover bg-gray-900 rounded-lg aspect-video"
      />
      <div className="absolute bottom-2 left-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-sm">
        Participant
      </div>
    </div>
  );
};

export default GroupDiscussion;