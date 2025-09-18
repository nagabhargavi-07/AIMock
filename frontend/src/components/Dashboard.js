import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Dashboard = ({ user }) => {
  const [analytics, setAnalytics] = useState(null);
  const [recentInterviews, setRecentInterviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      // Fetch user analytics
      const analyticsResponse = await axios.get(`${API}/analytics/performance?user_id=${user.uid}`);
      setAnalytics(analyticsResponse.data);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-600">Welcome back! Here's your interview performance overview.</p>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="p-2 bg-blue-100 rounded-lg">
                <span className="text-2xl text-blue-600">🎤</span>
              </div>
              <div className="ml-4">
                <p className="text-sm text-gray-600">Total Interviews</p>
                <p className="text-2xl font-bold text-gray-900">
                  {analytics?.total_interviews || 0}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 rounded-lg">
                <span className="text-2xl text-green-600">💪</span>
              </div>
              <div className="ml-4">
                <p className="text-sm text-gray-600">Avg Confidence</p>
                <p className="text-2xl font-bold text-gray-900">
                  {analytics?.avg_confidence ? `${Math.round(analytics.avg_confidence * 100)}%` : '0%'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="p-2 bg-purple-100 rounded-lg">
                <span className="text-2xl text-purple-600">💬</span>
              </div>
              <div className="ml-4">
                <p className="text-sm text-gray-600">Avg Clarity</p>
                <p className="text-2xl font-bold text-gray-900">
                  {analytics?.avg_clarity ? `${Math.round(analytics.avg_clarity * 100)}%` : '0%'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="p-2 bg-orange-100 rounded-lg">
                <span className="text-2xl text-orange-600">🎯</span>
              </div>
              <div className="ml-4">
                <p className="text-sm text-gray-600">Technical Accuracy</p>
                <p className="text-2xl font-bold text-gray-900">
                  {analytics?.avg_technical_accuracy ? `${Math.round(analytics.avg_technical_accuracy * 100)}%` : '0%'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Strengths and Weaknesses */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-green-600">💪 Your Strengths</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics?.strengths && analytics.strengths.length > 0 ? (
              <ul className="space-y-2">
                {analytics.strengths.map((strength, index) => (
                  <li key={index} className="flex items-center text-green-700">
                    <span className="mr-2">✓</span>
                    {strength}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-gray-500">Take more interviews to identify your strengths!</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-orange-600">🎯 Areas to Improve</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics?.weaknesses && analytics.weaknesses.length > 0 ? (
              <ul className="space-y-2">
                {analytics.weaknesses.map((weakness, index) => (
                  <li key={index} className="flex items-center text-orange-700">
                    <span className="mr-2">→</span>
                    {weakness}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-gray-500">Great job! No major weaknesses identified.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>🚀 Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
              <h3 className="font-semibold text-blue-900">Start Mock Interview</h3>
              <p className="text-sm text-blue-700 mt-1">Practice with AI-generated questions</p>
              <button className="mt-3 px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700">
                Start Now
              </button>
            </div>
            
            <div className="p-4 bg-green-50 rounded-lg border border-green-200">
              <h3 className="font-semibold text-green-900">Analyze Resume</h3>
              <p className="text-sm text-green-700 mt-1">Get ATS score and improvement tips</p>
              <button className="mt-3 px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700">
                Upload Resume
              </button>
            </div>
            
            <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
              <h3 className="font-semibold text-purple-900">Join Group Discussion</h3>
              <p className="text-sm text-purple-700 mt-1">Practice with peers in real-time</p>
              <button className="mt-3 px-4 py-2 bg-purple-600 text-white rounded-md text-sm hover:bg-purple-700">
                Join Room
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Performance Trend */}
      {analytics?.improvement_trend && analytics.improvement_trend.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>📈 Performance Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {analytics.improvement_trend.slice(-5).map((trend, index) => (
                <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                  <span className="text-sm font-medium">Session {trend.interview_batch}</span>
                  <div className="flex space-x-4 text-sm">
                    <span className="text-blue-600">
                      Confidence: {Math.round(trend.confidence * 100)}%
                    </span>
                    <span className="text-green-600">
                      Clarity: {Math.round(trend.clarity * 100)}%
                    </span>
                    <span className="text-orange-600">
                      Technical: {Math.round(trend.technical * 100)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Dashboard;