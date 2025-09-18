import os
import logging
import asyncio
import json
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import List, Optional, Dict, Any
import io
import base64

# FastAPI imports
from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form, Depends, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from dotenv import load_dotenv

# Database imports
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field

# AI/ML imports
import torch
from transformers import pipeline, AutoTokenizer, AutoModelForSequenceClassification
import nltk
from nltk.sentiment import SentimentIntensityAnalyzer
import speech_recognition as sr
from pydub import AudioSegment
import textstat

# Document processing imports
from PyPDF2 import PdfReader
from docx import Document
import re
from collections import Counter

# File handling
import aiofiles
from io import BytesIO
import tempfile

# Initialize environment
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Initialize AI models
logger.info("Loading AI models...")

# Download required NLTK data
try:
    nltk.download('vader_lexicon', quiet=True)
    nltk.download('punkt', quiet=True)
    nltk.download('stopwords', quiet=True)
except Exception as e:
    logger.warning(f"NLTK download failed: {e}")

# Initialize sentiment analyzer
try:
    sentiment_analyzer = SentimentIntensityAnalyzer()
    logger.info("NLTK sentiment analyzer loaded")
except Exception as e:
    logger.error(f"Failed to load NLTK sentiment analyzer: {e}")
    sentiment_analyzer = None

# Initialize Hugging Face models
hf_token = os.environ.get('HUGGINGFACE_API_TOKEN')

try:
    # Question generation model
    question_generator = pipeline(
        "text2text-generation",
        model="microsoft/DialoGPT-medium",
        tokenizer="microsoft/DialoGPT-medium",
        use_auth_token=hf_token
    )
    logger.info("Question generator loaded")
except Exception as e:
    logger.error(f"Failed to load question generator: {e}")
    question_generator = None

try:
    # Emotion detection model
    emotion_classifier = pipeline(
        "text-classification",
        model="j-hartmann/emotion-english-distilroberta-base",
        use_auth_token=hf_token
    )
    logger.info("Emotion classifier loaded")
except Exception as e:
    logger.error(f"Failed to load emotion classifier: {e}")
    emotion_classifier = None

try:
    # Confidence analysis model
    confidence_analyzer = pipeline(
        "text-classification",
        model="nlptown/bert-base-multilingual-uncased-sentiment",
        use_auth_token=hf_token
    )
    logger.info("Confidence analyzer loaded")
except Exception as e:
    logger.error(f"Failed to load confidence analyzer: {e}")
    confidence_analyzer = None

# FastAPI app setup
app = FastAPI(title="AI Mock Interview Platform", version="1.0.0")
api_router = APIRouter(prefix="/api")

# WebSocket connection manager for group discussions
class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, List[WebSocket]] = {}
        
    async def connect(self, websocket: WebSocket, room_id: str):
        await websocket.accept()
        if room_id not in self.active_connections:
            self.active_connections[room_id] = []
        self.active_connections[room_id].append(websocket)
        
    def disconnect(self, websocket: WebSocket, room_id: str):
        if room_id in self.active_connections:
            self.active_connections[room_id].remove(websocket)
            if not self.active_connections[room_id]:
                del self.active_connections[room_id]
                
    async def send_personal_message(self, message: str, websocket: WebSocket):
        await websocket.send_text(message)
        
    async def broadcast(self, message: str, room_id: str):
        if room_id in self.active_connections:
            for connection in self.active_connections[room_id]:
                try:
                    await connection.send_text(message)
                except:
                    pass

manager = ConnectionManager()

# Pydantic Models
class JobDescription(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    title: str
    company: str
    description: str
    required_skills: List[str]
    difficulty: str  # beginner, intermediate, advanced
    created_at: datetime = Field(default_factory=datetime.utcnow)

class JobDescriptionCreate(BaseModel):
    title: str
    company: str
    description: str
    required_skills: List[str]
    difficulty: str

class InterviewQuestion(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    job_id: str
    question: str
    category: str  # technical, behavioral, general
    difficulty: str
    expected_keywords: List[str]

class InterviewSession(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    job_id: str
    questions: List[str]
    current_question: int = 0
    status: str = "active"  # active, completed, paused
    created_at: datetime = Field(default_factory=datetime.utcnow)

class InterviewResponse(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    question_id: str
    user_answer: str
    audio_transcript: Optional[str] = None
    confidence_score: float
    clarity_score: float
    technical_accuracy: float
    sentiment_score: float
    emotion: str
    feedback: str
    created_at: datetime = Field(default_factory=datetime.utcnow)

class ResumeAnalysis(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    filename: str
    ats_score: float
    matched_keywords: List[str]
    missing_keywords: List[str]
    suggestions: List[str]
    format_score: float
    readability_score: float
    created_at: datetime = Field(default_factory=datetime.utcnow)

class GroupDiscussion(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    room_code: str
    creator_id: str
    topic: str
    participants: List[str] = []
    max_participants: int = 6
    status: str = "waiting"  # waiting, active, completed
    created_at: datetime = Field(default_factory=datetime.utcnow)

class UserAnalytics(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    total_interviews: int = 0
    avg_confidence: float = 0.0
    avg_clarity: float = 0.0
    avg_technical_accuracy: float = 0.0
    strengths: List[str] = []
    weaknesses: List[str] = []
    improvement_trend: List[Dict] = []
    last_updated: datetime = Field(default_factory=datetime.utcnow)

class SubmitAnswerRequest(BaseModel):
    session_id: str
    question_id: str
    user_answer: str
    audio_transcript: Optional[str] = None

# Utility Functions
def analyze_text_confidence(text: str) -> float:
    """Analyze confidence based on text patterns"""
    try:
        if not text:
            return 0.0
            
        # Factors that indicate confidence
        confident_words = ['definitely', 'certainly', 'absolutely', 'clearly', 'obviously', 'surely']
        uncertain_words = ['maybe', 'perhaps', 'possibly', 'might', 'could', 'unsure', 'think']
        
        words = text.lower().split()
        confident_count = sum(1 for word in words if word in confident_words)
        uncertain_count = sum(1 for word in words if word in uncertain_words)
        
        # Base confidence from sentence structure
        sentences = text.split('.')
        declarative_sentences = sum(1 for s in sentences if s.strip() and not s.strip().endswith('?'))
        question_sentences = sum(1 for s in sentences if s.strip().endswith('?'))
        
        # Calculate confidence score
        base_score = 0.5
        if len(words) > 0:
            confident_factor = (confident_count / len(words)) * 100
            uncertain_factor = (uncertain_count / len(words)) * 100
            declarative_factor = declarative_sentences / max(len(sentences), 1)
            
            confidence_score = base_score + confident_factor - uncertain_factor + (declarative_factor * 0.3)
            return max(0.0, min(1.0, confidence_score))
        
        return base_score
    except Exception as e:
        logger.error(f"Error analyzing confidence: {e}")
        return 0.5

def analyze_text_clarity(text: str) -> float:
    """Analyze clarity based on readability and structure"""
    try:
        if not text:
            return 0.0
            
        # Use textstat for readability analysis
        flesch_score = textstat.flesch_reading_ease(text)
        
        # Normalize flesch score to 0-1 range
        clarity_score = max(0.0, min(1.0, flesch_score / 100))
        
        # Adjust for sentence length and complexity
        sentences = text.split('.')
        avg_sentence_length = sum(len(s.split()) for s in sentences) / max(len(sentences), 1)
        
        # Penalize very long or very short sentences
        if avg_sentence_length < 5 or avg_sentence_length > 25:
            clarity_score *= 0.8
            
        return clarity_score
    except Exception as e:
        logger.error(f"Error analyzing clarity: {e}")
        return 0.5

def analyze_technical_accuracy(text: str, expected_keywords: List[str]) -> float:
    """Analyze technical accuracy based on keyword matching"""
    try:
        if not text or not expected_keywords:
            return 0.0
            
        text_lower = text.lower()
        matched_keywords = sum(1 for keyword in expected_keywords if keyword.lower() in text_lower)
        
        accuracy_score = matched_keywords / len(expected_keywords)
        return max(0.0, min(1.0, accuracy_score))
    except Exception as e:
        logger.error(f"Error analyzing technical accuracy: {e}")
        return 0.0

def generate_interview_questions(job_description: str, difficulty: str, count: int = 5) -> List[Dict]:
    """Generate interview questions based on job description"""
    try:
        questions = []
        
        # Define question templates based on difficulty
        if difficulty == "beginner":
            templates = [
                f"What do you know about {job_description}?",
                f"Why are you interested in this role?",
                f"What skills do you have that make you suitable for this position?",
                f"How would you describe your experience with the main requirements?",
                f"What are your career goals in this field?"
            ]
        elif difficulty == "intermediate":
            templates = [
                f"How would you handle a challenging situation in {job_description}?",
                f"Describe your experience with the key technologies mentioned.",
                f"What methodology would you use to approach complex problems?",
                f"How do you stay updated with industry trends?",
                f"Can you walk me through your problem-solving process?"
            ]
        else:  # advanced
            templates = [
                f"Design a system architecture for a large-scale application.",
                f"How would you optimize performance in a high-traffic scenario?",
                f"Explain the trade-offs between different technical approaches.",
                f"What are the latest innovations in this field?",
                f"How would you lead a team through a complex technical challenge?"
            ]
        
        # Extract keywords from job description
        words = re.findall(r'\b\w+\b', job_description.lower())
        common_words = ['the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by']
        keywords = [word for word in words if len(word) > 3 and word not in common_words]
        
        for i, template in enumerate(templates[:count]):
            questions.append({
                "id": str(uuid.uuid4()),
                "question": template,
                "category": "technical" if i % 2 == 0 else "behavioral",
                "difficulty": difficulty,
                "expected_keywords": keywords[:10]  # Top 10 relevant keywords
            })
        
        return questions
    except Exception as e:
        logger.error(f"Error generating questions: {e}")
        return []

def calculate_ats_score(resume_text: str, job_description: str) -> Dict:
    """Calculate ATS score and provide suggestions"""
    try:
        if not resume_text or not job_description:
            return {"ats_score": 0.0, "matched_keywords": [], "missing_keywords": [], "suggestions": []}
        
        # Extract keywords from job description
        job_words = re.findall(r'\b\w+\b', job_description.lower())
        job_keywords = [word for word in job_words if len(word) > 3]
        job_keyword_freq = Counter(job_keywords)
        important_keywords = [word for word, freq in job_keyword_freq.most_common(20)]
        
        # Extract keywords from resume
        resume_words = re.findall(r'\b\w+\b', resume_text.lower())
        resume_keywords = set(resume_words)
        
        # Find matches
        matched_keywords = [kw for kw in important_keywords if kw in resume_keywords]
        missing_keywords = [kw for kw in important_keywords if kw not in resume_keywords]
        
        # Calculate ATS score
        ats_score = len(matched_keywords) / len(important_keywords) if important_keywords else 0
        
        # Generate suggestions
        suggestions = []
        if len(missing_keywords) > 0:
            suggestions.append(f"Add these missing keywords: {', '.join(missing_keywords[:5])}")
        
        if ats_score < 0.3:
            suggestions.append("Your resume lacks relevant keywords. Consider adding more job-specific terms.")
        elif ats_score < 0.6:
            suggestions.append("Good keyword coverage, but there's room for improvement.")
        else:
            suggestions.append("Excellent keyword coverage! Your resume is well-optimized.")
        
        # Format analysis
        if len(resume_text.split()) < 200:
            suggestions.append("Your resume seems too short. Consider adding more details about your experience.")
        elif len(resume_text.split()) > 800:
            suggestions.append("Your resume might be too long. Consider condensing to 1-2 pages.")
            
        return {
            "ats_score": ats_score,
            "matched_keywords": matched_keywords,
            "missing_keywords": missing_keywords,
            "suggestions": suggestions
        }
    except Exception as e:
        logger.error(f"Error calculating ATS score: {e}")
        return {"ats_score": 0.0, "matched_keywords": [], "missing_keywords": [], "suggestions": ["Error analyzing resume"]}

async def extract_text_from_pdf(file_content: bytes) -> str:
    """Extract text from PDF file with error handling"""
    try:
        pdf_file = BytesIO(file_content)
        reader = PdfReader(pdf_file)
        text = ""
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n"
        
        # If PyPDF2 fails or returns empty text, try alternative approach
        if not text.strip():
            # Fallback: treat as plain text if PDF parsing fails
            try:
                text = file_content.decode('utf-8', errors='ignore')
            except:
                text = ""
        
        return text.strip()
    except Exception as e:
        logger.error(f"Error extracting PDF text: {e}")
        # Fallback: try to decode as plain text
        try:
            return file_content.decode('utf-8', errors='ignore').strip()
        except:
            return ""

async def extract_text_from_docx(file_content: bytes) -> str:
    """Extract text from DOCX file"""
    try:
        docx_file = BytesIO(file_content)
        doc = Document(docx_file)
        text = ""
        for paragraph in doc.paragraphs:
            text += paragraph.text + "\n"
        return text
    except Exception as e:
        logger.error(f"Error extracting DOCX text: {e}")
        return ""

# API Routes

@api_router.get("/")
async def root():
    return {"message": "AI Mock Interview Platform API", "version": "1.0.0"}

# Job Description Routes
@api_router.post("/job-descriptions", response_model=JobDescription)
async def create_job_description(job_data: JobDescriptionCreate, user_id: str = "default_user"):
    try:
        job_dict = job_data.dict()
        job_obj = JobDescription(**job_dict, user_id=user_id)
        await db.job_descriptions.insert_one(job_obj.dict())
        return job_obj
    except Exception as e:
        logger.error(f"Error creating job description: {e}")
        raise HTTPException(status_code=500, detail="Failed to create job description")

@api_router.get("/job-descriptions", response_model=List[JobDescription])
async def get_job_descriptions(user_id: str = "default_user"):
    try:
        jobs = await db.job_descriptions.find({"user_id": user_id}, {"_id": 0}).to_list(100)
        return [JobDescription(**job) for job in jobs]
    except Exception as e:
        logger.error(f"Error fetching job descriptions: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch job descriptions")

# Mock Interview Routes
@api_router.post("/interviews/start")
async def start_interview(job_id: str, user_id: str = "default_user"):
    try:
        # Get job description
        job = await db.job_descriptions.find_one({"id": job_id}, {"_id": 0})
        if not job:
            raise HTTPException(status_code=404, detail="Job description not found")
        
        # Generate questions
        questions_data = generate_interview_questions(
            job["description"], 
            job["difficulty"], 
            count=5
        )
        
        # Save questions to database
        for q_data in questions_data:
            q_data["job_id"] = job_id
            await db.interview_questions.insert_one(q_data)
        
        # Create interview session
        session = InterviewSession(
            user_id=user_id,
            job_id=job_id,
            questions=[q["id"] for q in questions_data]
        )
        
        await db.interview_sessions.insert_one(session.dict())
        
        # Clean questions_data to remove any MongoDB ObjectId references
        clean_questions = []
        for q in questions_data:
            clean_q = {k: v for k, v in q.items() if k != "_id"}
            clean_questions.append(clean_q)
        
        return {
            "session_id": session.id,
            "questions": clean_questions,
            "current_question": 0
        }
    except Exception as e:
        logger.error(f"Error starting interview: {e}")
        raise HTTPException(status_code=500, detail="Failed to start interview")

@api_router.post("/interviews/submit-answer")
async def submit_answer(request: SubmitAnswerRequest):
    try:
        # Get session and question
        session = await db.interview_sessions.find_one({"id": request.session_id}, {"_id": 0})
        question = await db.interview_questions.find_one({"id": request.question_id}, {"_id": 0})
        
        if not session or not question:
            raise HTTPException(status_code=404, detail="Session or question not found")
        
        # Analyze the answer
        confidence_score = analyze_text_confidence(request.user_answer)
        clarity_score = analyze_text_clarity(request.user_answer)
        technical_accuracy = analyze_technical_accuracy(request.user_answer, question.get("expected_keywords", []))
        
        # Sentiment analysis
        sentiment_score = 0.5
        emotion = "neutral"
        
        if sentiment_analyzer:
            sentiment = sentiment_analyzer.polarity_scores(request.user_answer)
            sentiment_score = (sentiment['compound'] + 1) / 2  # Normalize to 0-1
        
        if emotion_classifier:
            emotion_result = emotion_classifier(request.user_answer)
            emotion = emotion_result[0]['label'].lower()
        
        # Generate feedback
        feedback_parts = []
        
        if confidence_score >= 0.7:
            feedback_parts.append("You demonstrated good confidence in your answer.")
        elif confidence_score >= 0.4:
            feedback_parts.append("Your confidence could be improved. Try to be more assertive.")
        else:
            feedback_parts.append("Work on building confidence. Avoid uncertain language.")
        
        if clarity_score >= 0.7:
            feedback_parts.append("Your answer was clear and well-structured.")
        else:
            feedback_parts.append("Try to improve clarity by using simpler sentences and better structure.")
        
        if technical_accuracy >= 0.6:
            feedback_parts.append("Good technical knowledge demonstrated.")
        else:
            feedback_parts.append("Include more relevant technical details and keywords.")
        
        feedback = " ".join(feedback_parts)
        
        # Save response
        response = InterviewResponse(
            session_id=request.session_id,
            question_id=request.question_id,
            user_answer=request.user_answer,
            audio_transcript=request.audio_transcript,
            confidence_score=confidence_score,
            clarity_score=clarity_score,
            technical_accuracy=technical_accuracy,
            sentiment_score=sentiment_score,
            emotion=emotion,
            feedback=feedback
        )
        
        await db.interview_responses.insert_one(response.dict())
        
        # Update session
        await db.interview_sessions.update_one(
            {"id": request.session_id},
            {"$inc": {"current_question": 1}}
        )
        
        return {
            "confidence_score": confidence_score,
            "clarity_score": clarity_score,
            "technical_accuracy": technical_accuracy,
            "sentiment_score": sentiment_score,
            "emotion": emotion,
            "feedback": feedback
        }
    except Exception as e:
        logger.error(f"Error submitting answer: {e}")
        raise HTTPException(status_code=500, detail="Failed to submit answer")

@api_router.get("/interviews/{session_id}/results")
async def get_interview_results(session_id: str):
    try:
        responses = await db.interview_responses.find({"session_id": session_id}, {"_id": 0}).to_list(100)
        
        if not responses:
            raise HTTPException(status_code=404, detail="Interview results not found")
        
        # Calculate overall scores
        avg_confidence = sum(r["confidence_score"] for r in responses) / len(responses)
        avg_clarity = sum(r["clarity_score"] for r in responses) / len(responses)
        avg_technical = sum(r["technical_accuracy"] for r in responses) / len(responses)
        
        # Overall feedback
        overall_feedback = []
        if avg_confidence >= 0.7:
            overall_feedback.append("Strong confidence throughout the interview.")
        else:
            overall_feedback.append("Work on building confidence.")
        
        if avg_clarity >= 0.7:
            overall_feedback.append("Clear communication skills.")
        else:
            overall_feedback.append("Improve clarity and structure of answers.")
        
        if avg_technical >= 0.6:
            overall_feedback.append("Good technical knowledge.")
        else:
            overall_feedback.append("Strengthen technical skills and use more relevant keywords.")
        
        return {
            "session_id": session_id,
            "total_questions": len(responses),
            "avg_confidence": avg_confidence,
            "avg_clarity": avg_clarity,
            "avg_technical_accuracy": avg_technical,
            "overall_score": (avg_confidence + avg_clarity + avg_technical) / 3,
            "overall_feedback": " ".join(overall_feedback),
            "detailed_responses": responses
        }
    except Exception as e:
        logger.error(f"Error getting interview results: {e}")
        raise HTTPException(status_code=500, detail="Failed to get interview results")

# Resume Analyzer Routes
@api_router.post("/resume/analyze")
async def analyze_resume(
    file: UploadFile = File(...),
    job_id: str = Form(...),
    user_id: str = "default_user"
):
    try:
        # Get job description
        job = await db.job_descriptions.find_one({"id": job_id}, {"_id": 0})
        if not job:
            raise HTTPException(status_code=404, detail="Job description not found")
        
        # Read file content
        file_content = await file.read()
        
        # Extract text based on file type
        resume_text = ""
        if file.filename.lower().endswith('.pdf'):
            resume_text = await extract_text_from_pdf(file_content)
        elif file.filename.lower().endswith('.docx'):
            resume_text = await extract_text_from_docx(file_content)
        elif file.filename.lower().endswith('.txt'):
            # Handle plain text files
            resume_text = file_content.decode('utf-8', errors='ignore')
        else:
            raise HTTPException(status_code=400, detail="Unsupported file type. Please upload PDF, DOCX, or TXT.")
        
        # Fallback if no text extracted
        if not resume_text or len(resume_text.strip()) < 10:
            # Try to decode as plain text as last resort
            try:
                resume_text = file_content.decode('utf-8', errors='ignore')
                if len(resume_text.strip()) < 10:
                    raise HTTPException(status_code=400, detail="Could not extract meaningful text from file. Please ensure the file contains readable text.")
            except:
                raise HTTPException(status_code=400, detail="Could not extract text from file. Please try a different file format.")
        
        # Calculate ATS score
        ats_analysis = calculate_ats_score(resume_text, job["description"])
        
        # Calculate format and readability scores
        format_score = 0.8  # Default good format score
        try:
            readability_score = textstat.flesch_reading_ease(resume_text) / 100
            readability_score = max(0.0, min(1.0, readability_score))
        except:
            readability_score = 0.7  # Default if calculation fails
        
        # Create analysis record
        analysis = ResumeAnalysis(
            user_id=user_id,
            filename=file.filename,
            ats_score=ats_analysis["ats_score"],
            matched_keywords=ats_analysis["matched_keywords"],
            missing_keywords=ats_analysis["missing_keywords"],
            suggestions=ats_analysis["suggestions"],
            format_score=format_score,
            readability_score=readability_score
        )
        
        await db.resume_analyses.insert_one(analysis.dict())
        
        return analysis
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error analyzing resume: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to analyze resume: {str(e)}")

@api_router.get("/resume/history", response_model=List[ResumeAnalysis])
async def get_resume_history(user_id: str = "default_user"):
    try:
        analyses = await db.resume_analyses.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(50)
        return [ResumeAnalysis(**analysis) for analysis in analyses]
    except Exception as e:
        logger.error(f"Error fetching resume history: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch resume history")

# Group Discussion Routes
@api_router.post("/group-discussions/create")
async def create_group_discussion(
    topic: str,
    max_participants: int = 6,
    creator_id: str = "default_user"
):
    try:
        room_code = str(uuid.uuid4())[:8].upper()
        
        discussion = GroupDiscussion(
            room_code=room_code,
            creator_id=creator_id,
            topic=topic,
            max_participants=max_participants
        )
        
        await db.group_discussions.insert_one(discussion.dict())
        
        return {
            "room_id": discussion.id,
            "room_code": room_code,
            "topic": topic,
            "max_participants": max_participants
        }
    except Exception as e:
        logger.error(f"Error creating group discussion: {e}")
        raise HTTPException(status_code=500, detail="Failed to create group discussion")

@api_router.post("/group-discussions/join")
async def join_group_discussion(room_code: str, user_id: str = "default_user"):
    try:
        discussion = await db.group_discussions.find_one({"room_code": room_code}, {"_id": 0})
        if not discussion:
            raise HTTPException(status_code=404, detail="Room not found")
        
        if len(discussion["participants"]) >= discussion["max_participants"]:
            raise HTTPException(status_code=400, detail="Room is full")
        
        if user_id not in discussion["participants"]:
            await db.group_discussions.update_one(
                {"room_code": room_code},
                {"$push": {"participants": user_id}}
            )
        
        return {
            "room_id": discussion["id"],
            "topic": discussion["topic"],
            "participants": discussion["participants"] + [user_id]
        }
    except Exception as e:
        logger.error(f"Error joining group discussion: {e}")
        raise HTTPException(status_code=500, detail="Failed to join group discussion")

# Analytics Routes
@api_router.get("/analytics/performance")
async def get_user_analytics(user_id: str = "default_user"):
    try:
        # Get all interview responses for user
        sessions = await db.interview_sessions.find({"user_id": user_id}, {"_id": 0}).to_list(100)
        session_ids = [s["id"] for s in sessions]
        
        responses = await db.interview_responses.find({"session_id": {"$in": session_ids}}, {"_id": 0}).to_list(1000)
        
        if not responses:
            return UserAnalytics(user_id=user_id)
        
        # Calculate averages
        total_interviews = len(set(r["session_id"] for r in responses))
        avg_confidence = sum(r["confidence_score"] for r in responses) / len(responses)
        avg_clarity = sum(r["clarity_score"] for r in responses) / len(responses)
        avg_technical = sum(r["technical_accuracy"] for r in responses) / len(responses)
        
        # Determine strengths and weaknesses
        strengths = []
        weaknesses = []
        
        if avg_confidence >= 0.7:
            strengths.append("Confidence")
        else:
            weaknesses.append("Confidence")
        
        if avg_clarity >= 0.7:
            strengths.append("Communication Clarity")
        else:
            weaknesses.append("Communication Clarity")
        
        if avg_technical >= 0.6:
            strengths.append("Technical Knowledge")
        else:
            weaknesses.append("Technical Knowledge")
        
        # Calculate improvement trend (last 10 interviews)
        recent_responses = sorted(responses, key=lambda x: x["created_at"])[-50:]  # Last 50 responses
        trend_data = []
        
        for i in range(0, len(recent_responses), 5):  # Group by 5 responses
            batch = recent_responses[i:i+5]
            if len(batch) >= 3:  # Need at least 3 responses for meaningful average
                trend_data.append({
                    "interview_batch": len(trend_data) + 1,
                    "confidence": sum(r["confidence_score"] for r in batch) / len(batch),
                    "clarity": sum(r["clarity_score"] for r in batch) / len(batch),
                    "technical": sum(r["technical_accuracy"] for r in batch) / len(batch)
                })
        
        analytics = UserAnalytics(
            user_id=user_id,
            total_interviews=total_interviews,
            avg_confidence=avg_confidence,
            avg_clarity=avg_clarity,
            avg_technical_accuracy=avg_technical,
            strengths=strengths,
            weaknesses=weaknesses,
            improvement_trend=trend_data
        )
        
        # Save/update analytics
        await db.user_analytics.replace_one(
            {"user_id": user_id},
            analytics.dict(),
            upsert=True
        )
        
        return analytics
    except Exception as e:
        logger.error(f"Error getting user analytics: {e}")
        raise HTTPException(status_code=500, detail="Failed to get user analytics")

# WebSocket endpoint for group discussions
@api_router.websocket("/group-discussions/{room_id}/ws")
async def group_discussion_websocket(websocket: WebSocket, room_id: str):
    await manager.connect(websocket, room_id)
    try:
        while True:
            data = await websocket.receive_text()
            message_data = json.loads(data)
            
            # Broadcast message to all participants in the room
            await manager.broadcast(data, room_id)
            
            # If it's a speech message, analyze it
            if message_data.get("type") == "speech":
                user_id = message_data.get("user_id")
                speech_text = message_data.get("text")
                
                if speech_text:
                    # Analyze the speech
                    confidence = analyze_text_confidence(speech_text)
                    clarity = analyze_text_clarity(speech_text)
                    
                    # Send feedback back to the user
                    feedback_message = json.dumps({
                        "type": "feedback",
                        "user_id": user_id,
                        "confidence": confidence,
                        "clarity": clarity,
                        "message": f"Confidence: {confidence:.2%}, Clarity: {clarity:.2%}"
                    })
                    
                    await manager.send_personal_message(feedback_message, websocket)
    except WebSocketDisconnect:
        manager.disconnect(websocket, room_id)

# Include router in main app
app.include_router(api_router)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)