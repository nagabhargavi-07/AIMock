import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Progress } from './ui/progress';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const ResumeAnalyzer = ({ user }) => {
  const [jobs, setJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    fetchJobs();
    fetchHistory();
  }, []);

  const fetchJobs = async () => {
    try {
      const response = await axios.get(`${API}/job-descriptions?user_id=${user.uid}`);
      setJobs(response.data);
    } catch (error) {
      console.error('Error fetching jobs:', error);
    }
  };

  const fetchHistory = async () => {
    try {
      const response = await axios.get(`${API}/resume/history?user_id=${user.uid}`);
      setHistory(response.data);
    } catch (error) {
      console.error('Error fetching history:', error);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type === 'application/pdf' || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        setSelectedFile(file);
      } else {
        alert('Please upload a PDF or DOCX file.');
      }
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.type === 'application/pdf' || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        setSelectedFile(file);
      } else {
        alert('Please upload a PDF or DOCX file.');
      }
    }
  };

  const analyzeResume = async () => {
    if (!selectedFile || !selectedJob) {
      alert('Please select both a resume file and a job description.');
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('job_id', selectedJob);
      formData.append('user_id', user.uid);

      const response = await axios.post(`${API}/resume/analyze`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setAnalysis(response.data);
      fetchHistory(); // Refresh history
    } catch (error) {
      console.error('Error analyzing resume:', error);
      alert('Error analyzing resume. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getScoreColor = (score) => {
    if (score >= 0.7) return 'text-green-600';
    if (score >= 0.4) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getScoreLabel = (score) => {
    if (score >= 0.7) return 'Excellent';
    if (score >= 0.4) return 'Good';
    return 'Needs Improvement';
  };

  const resetAnalysis = () => {
    setSelectedFile(null);
    setSelectedJob('');
    setAnalysis(null);
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Resume ATS Analyzer</h1>
        <p className="text-gray-600">Get your ATS score and optimization suggestions</p>
      </div>

      {!analysis ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upload Section */}
          <Card>
            <CardHeader>
              <CardTitle>📄 Upload Resume</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div
                className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                  dragActive 
                    ? 'border-indigo-500 bg-indigo-50' 
                    : 'border-gray-300 hover:border-gray-400'
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                {selectedFile ? (
                  <div>
                    <div className="text-4xl mb-2">📄</div>
                    <p className="font-medium text-gray-900">{selectedFile.name}</p>
                    <p className="text-sm text-gray-500">
                      {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      onClick={() => setSelectedFile(null)}
                    >
                      Remove
                    </Button>
                  </div>
                ) : (
                  <div>
                    <div className="text-4xl mb-2">📁</div>
                    <p className="text-gray-600 mb-2">
                      Drag and drop your resume here, or click to browse
                    </p>
                    <p className="text-sm text-gray-500 mb-4">
                      Supports PDF and DOCX files
                    </p>
                    <Input
                      type="file"
                      accept=".pdf,.docx"
                      onChange={handleFileSelect}
                      className="hidden"
                      id="resume-upload"
                    />
                    <Label
                      htmlFor="resume-upload"
                      className="cursor-pointer inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                    >
                      Choose File
                    </Label>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Job Selection */}
          <Card>
            <CardHeader>
              <CardTitle>🎯 Select Target Job</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Job Description to Compare Against:</Label>
                <Select value={selectedJob} onValueChange={setSelectedJob}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select a job position" />
                  </SelectTrigger>
                  <SelectContent>
                    {jobs.map((job) => (
                      <SelectItem key={job.id} value={job.id}>
                        {job.title} at {job.company}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedJob && (
                <div className="p-4 bg-blue-50 rounded-lg">
                  <h3 className="font-semibold text-blue-900 mb-2">Analysis Features:</h3>
                  <ul className="text-sm text-blue-800 space-y-1">
                    <li>✓ ATS compatibility score</li>
                    <li>✓ Keyword matching analysis</li>
                    <li>✓ Missing keywords identification</li>
                    <li>✓ Format and readability assessment</li>
                    <li>✓ Personalized improvement suggestions</li>
                  </ul>
                </div>
              )}

              <Button
                onClick={analyzeResume}
                disabled={!selectedFile || !selectedJob || loading}
                className="w-full bg-indigo-600 hover:bg-indigo-700"
              >
                {loading ? (
                  <div className="flex items-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Analyzing Resume...
                  </div>
                ) : (
                  'Analyze Resume'
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : (
        /* Analysis Results */
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-gray-900">Analysis Results</h2>
            <Button variant="outline" onClick={resetAnalysis}>
              Analyze Another Resume
            </Button>
          </div>

          {/* Overall ATS Score */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>🎯 ATS Compatibility Score</span>
                <span className={`text-3xl font-bold ${getScoreColor(analysis.ats_score)}`}>
                  {Math.round(analysis.ats_score * 100)}%
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-medium">ATS Score</span>
                    <span className={`text-sm font-medium ${getScoreColor(analysis.ats_score)}`}>
                      {getScoreLabel(analysis.ats_score)}
                    </span>
                  </div>
                  <Progress value={analysis.ats_score * 100} className="h-2" />
                </div>
                
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-medium">Format Score</span>
                    <span className={`text-sm font-medium ${getScoreColor(analysis.format_score)}`}>
                      {Math.round(analysis.format_score * 100)}%
                    </span>
                  </div>
                  <Progress value={analysis.format_score * 100} className="h-2" />
                </div>
                
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-medium">Readability Score</span>
                    <span className={`text-sm font-medium ${getScoreColor(analysis.readability_score)}`}>
                      {Math.round(analysis.readability_score * 100)}%
                    </span>
                  </div>
                  <Progress value={analysis.readability_score * 100} className="h-2" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Keyword Analysis */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-green-600">✅ Matched Keywords</CardTitle>
              </CardHeader>
              <CardContent>
                {analysis.matched_keywords && analysis.matched_keywords.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {analysis.matched_keywords.map((keyword, index) => (
                      <span
                        key={index}
                        className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium"
                      >
                        {keyword}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500">No keywords matched.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-red-600">❌ Missing Keywords</CardTitle>
              </CardHeader>
              <CardContent>
                {analysis.missing_keywords && analysis.missing_keywords.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {analysis.missing_keywords.slice(0, 10).map((keyword, index) => (
                      <span
                        key={index}
                        className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-medium"
                      >
                        {keyword}
                      </span>
                    ))}
                    {analysis.missing_keywords.length > 10 && (
                      <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-sm">
                        +{analysis.missing_keywords.length - 10} more
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-gray-500">Great! All important keywords found.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Suggestions */}
          <Card>
            <CardHeader>
              <CardTitle>💡 Improvement Suggestions</CardTitle>
            </CardHeader>
            <CardContent>
              {analysis.suggestions && analysis.suggestions.length > 0 ? (
                <ul className="space-y-3">
                  {analysis.suggestions.map((suggestion, index) => (
                    <li key={index} className="flex items-start">
                      <span className="text-indigo-600 mr-2 mt-1">•</span>
                      <span className="text-gray-700">{suggestion}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-gray-500">No specific suggestions at this time.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Analysis History */}
      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>📊 Analysis History</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2">File Name</th>
                    <th className="text-left py-2">ATS Score</th>
                    <th className="text-left py-2">Format Score</th>
                    <th className="text-left py-2">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 5).map((item, index) => (
                    <tr key={index} className="border-b">
                      <td className="py-2">{item.filename}</td>
                      <td className="py-2">
                        <span className={`font-medium ${getScoreColor(item.ats_score)}`}>
                          {Math.round(item.ats_score * 100)}%
                        </span>
                      </td>
                      <td className="py-2">
                        <span className={`font-medium ${getScoreColor(item.format_score)}`}>
                          {Math.round(item.format_score * 100)}%
                        </span>
                      </td>
                      <td className="py-2 text-gray-500">
                        {new Date(item.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {jobs.length === 0 && (
        <Card>
          <CardContent className="text-center py-12">
            <div className="text-6xl mb-4">📋</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No Job Descriptions Found</h3>
            <p className="text-gray-600 mb-4">Create a job description to start analyzing your resume</p>
            <Button className="bg-indigo-600 hover:bg-indigo-700">
              Add Job Description
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ResumeAnalyzer;