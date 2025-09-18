import requests
import sys
import json
import io
from datetime import datetime
from pathlib import Path

class AIInterviewPlatformTester:
    def __init__(self, base_url="https://aisimulate.preview.emergentagent.com"):
        self.base_url = base_url
        self.tests_run = 0
        self.tests_passed = 0
        self.test_data = {}

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'} if not files else {}

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers)
            elif method == 'POST':
                if files:
                    response = requests.post(url, data=data, files=files)
                else:
                    response = requests.post(url, json=data, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {error_data}")
                except:
                    print(f"   Error: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_health_check(self):
        """Test basic API health check"""
        success, response = self.run_test(
            "API Health Check",
            "GET",
            "api/",
            200
        )
        return success

    def test_create_job_description(self):
        """Test creating a job description"""
        job_data = {
            "title": "Senior Python Developer",
            "company": "Tech Corp",
            "description": "We are looking for a senior Python developer with experience in FastAPI, MongoDB, and AI/ML technologies. The candidate should have strong problem-solving skills and experience with REST APIs.",
            "required_skills": ["Python", "FastAPI", "MongoDB", "REST APIs", "AI/ML", "Problem Solving"],
            "difficulty": "intermediate"
        }
        
        success, response = self.run_test(
            "Create Job Description",
            "POST",
            "api/job-descriptions",
            200,
            data=job_data
        )
        
        if success and 'id' in response:
            self.test_data['job_id'] = response['id']
            return True
        return False

    def test_get_job_descriptions(self):
        """Test fetching job descriptions"""
        success, response = self.run_test(
            "Get Job Descriptions",
            "GET",
            "api/job-descriptions",
            200
        )
        return success

    def test_start_interview(self):
        """Test starting an interview session"""
        if 'job_id' not in self.test_data:
            print("❌ Cannot test interview - no job_id available")
            return False
            
        success, response = self.run_test(
            "Start Interview",
            "POST",
            f"api/interviews/start?job_id={self.test_data['job_id']}",
            200
        )
        
        if success and 'session_id' in response:
            self.test_data['session_id'] = response['session_id']
            self.test_data['questions'] = response.get('questions', [])
            return True
        return False

    def test_submit_answer(self):
        """Test submitting an interview answer"""
        if 'session_id' not in self.test_data or not self.test_data.get('questions'):
            print("❌ Cannot test answer submission - no session or questions available")
            return False
            
        question = self.test_data['questions'][0]
        answer_data = {
            "session_id": self.test_data['session_id'],
            "question_id": question['id'],
            "user_answer": "I have extensive experience with Python and FastAPI. I've built several REST APIs using FastAPI and have worked with MongoDB for data storage. I'm confident in my problem-solving abilities and have implemented AI/ML solutions in production environments.",
            "audio_transcript": "This is a test audio transcript"
        }
        
        success, response = self.run_test(
            "Submit Interview Answer",
            "POST",
            "api/interviews/submit-answer",
            200,
            data=answer_data
        )
        return success

    def test_get_interview_results(self):
        """Test getting interview results"""
        if 'session_id' not in self.test_data:
            print("❌ Cannot test results - no session_id available")
            return False
            
        success, response = self.run_test(
            "Get Interview Results",
            "GET",
            f"api/interviews/{self.test_data['session_id']}/results",
            200
        )
        return success

    def create_test_resume_file(self):
        """Create a test PDF-like content for resume testing"""
        resume_content = """
        John Doe
        Senior Python Developer
        
        EXPERIENCE:
        - 5+ years of Python development
        - Expert in FastAPI and REST APIs
        - Experience with MongoDB and database design
        - AI/ML implementation experience
        - Strong problem-solving skills
        - Team leadership experience
        
        SKILLS:
        Python, FastAPI, MongoDB, REST APIs, AI/ML, Machine Learning, 
        Problem Solving, Team Leadership, Software Architecture
        
        EDUCATION:
        Bachelor's in Computer Science
        """
        return resume_content.encode('utf-8')

    def test_resume_analysis(self):
        """Test resume analysis with file upload"""
        if 'job_id' not in self.test_data:
            print("❌ Cannot test resume analysis - no job_id available")
            return False
            
        # Create a test file - using PDF extension to pass validation
        test_file_content = self.create_test_resume_file()
        
        files = {
            'file': ('test_resume.pdf', io.BytesIO(test_file_content), 'application/pdf')
        }
        data = {
            'job_id': self.test_data['job_id']
        }
        
        success, response = self.run_test(
            "Resume Analysis (PDF)",
            "POST",
            "api/resume/analyze",
            200,
            data=data,
            files=files
        )
        return success

    def test_resume_history(self):
        """Test getting resume analysis history"""
        success, response = self.run_test(
            "Resume History",
            "GET",
            "api/resume/history",
            200
        )
        return success

    def test_create_group_discussion(self):
        """Test creating a group discussion room"""
        discussion_data = {
            "topic": "Technical Interview Best Practices",
            "max_participants": 6
        }
        
        success, response = self.run_test(
            "Create Group Discussion",
            "POST",
            f"api/group-discussions/create?topic={discussion_data['topic']}&max_participants={discussion_data['max_participants']}",
            200
        )
        
        if success and 'room_code' in response:
            self.test_data['room_code'] = response['room_code']
            return True
        return False

    def test_join_group_discussion(self):
        """Test joining a group discussion"""
        if 'room_code' not in self.test_data:
            print("❌ Cannot test join discussion - no room_code available")
            return False
            
        success, response = self.run_test(
            "Join Group Discussion",
            "POST",
            f"api/group-discussions/join?room_code={self.test_data['room_code']}",
            200
        )
        return success

    def test_user_analytics(self):
        """Test getting user analytics"""
        success, response = self.run_test(
            "User Analytics",
            "GET",
            "api/analytics/performance",
            200
        )
        return success

def main():
    print("🚀 Starting AI Mock Interview Platform API Tests")
    print("=" * 60)
    
    tester = AIInterviewPlatformTester()
    
    # Test sequence
    test_sequence = [
        ("Health Check", tester.test_health_check),
        ("Create Job Description", tester.test_create_job_description),
        ("Get Job Descriptions", tester.test_get_job_descriptions),
        ("Start Interview", tester.test_start_interview),
        ("Submit Answer", tester.test_submit_answer),
        ("Get Interview Results", tester.test_get_interview_results),
        ("Resume Analysis", tester.test_resume_analysis),
        ("Resume History", tester.test_resume_history),
        ("Create Group Discussion", tester.test_create_group_discussion),
        ("Join Group Discussion", tester.test_join_group_discussion),
        ("User Analytics", tester.test_user_analytics),
    ]
    
    # Run all tests
    for test_name, test_func in test_sequence:
        try:
            test_func()
        except Exception as e:
            print(f"❌ {test_name} failed with exception: {e}")
            tester.tests_run += 1
    
    # Print final results
    print("\n" + "=" * 60)
    print(f"📊 FINAL RESULTS")
    print(f"Tests Run: {tester.tests_run}")
    print(f"Tests Passed: {tester.tests_passed}")
    print(f"Tests Failed: {tester.tests_run - tester.tests_passed}")
    print(f"Success Rate: {(tester.tests_passed/tester.tests_run)*100:.1f}%")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
        return 0
    else:
        print("⚠️  Some tests failed. Check the details above.")
        return 1

if __name__ == "__main__":
    sys.exit(main())