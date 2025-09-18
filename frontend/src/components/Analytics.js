import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Analytics = ({ user }) => {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('all');

  useEffect(() => {
    fetchAnalytics();
  }, [timeRange]);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API}/analytics/performance?user_id=${user.uid}`);
      setAnalytics(response.data);
    } catch (error) {
      console.error('Error fetching analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  const getSkillColor = (skill) => {
    switch (skill.toLowerCase()) {
      case 'confidence': return '#3B82F6';
      case 'communication clarity': return '#10B981';
      case 'technical knowledge': return '#F59E0B';
      default: return '#6B7280';
    }
  };

  const getPerformanceLevel = (score) => {
    if (score >= 0.8) return { level: 'Excellent', color: '#10B981' };
    if (score >= 0.6) return { level: 'Good', color: '#F59E0B' };
    if (score >= 0.4) return { level: 'Fair', color: '#EF4444' };
    return { level: 'Needs Improvement', color: '#DC2626' };
  };

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-96">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading analytics...</p>
        </div>
      </div>
    );
  }

  if (!analytics || analytics.total_interviews === 0) {
    return (
      <div className="p-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Analytics Dashboard</h1>
          <p className="text-gray-600">Track your interview performance and improvement over time</p>
        </div>
        
        <Card className="mt-6">
          <CardContent className="text-center py-12">
            <div className="text-6xl mb-4">📊</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No Analytics Data Yet</h3>
            <p className="text-gray-600 mb-4">Complete some mock interviews to see your performance analytics</p>
            <button className="px-6 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700">
              Start Your First Interview
            </button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const skillsData = [
    { name: 'Confidence', value: analytics.avg_confidence * 100, color: '#3B82F6' },
    { name: 'Clarity', value: analytics.avg_clarity * 100, color: '#10B981' },
    { name: 'Technical', value: analytics.avg_technical_accuracy * 100, color: '#F59E0B' }
  ];

  const overallScore = (analytics.avg_confidence + analytics.avg_clarity + analytics.avg_technical_accuracy) / 3;
  const performanceLevel = getPerformanceLevel(overallScore);

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Analytics Dashboard</h1>
          <p className="text-gray-600">Your comprehensive interview performance analysis</p>
        </div>
        <div className="flex space-x-2">
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm"
          >
            <option value="all">All Time</option>
            <option value="30">Last 30 Days</option>
            <option value="7">Last 7 Days</option>
          </select>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="p-3 bg-blue-100 rounded-lg">
                <span className="text-2xl text-blue-600">🎤</span>
              </div>
              <div className="ml-4">
                <p className="text-sm text-gray-600">Total Interviews</p>
                <p className="text-3xl font-bold text-gray-900">{analytics.total_interviews}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="p-3 bg-green-100 rounded-lg">
                <span className="text-2xl text-green-600">⭐</span>
              </div>
              <div className="ml-4">
                <p className="text-sm text-gray-600">Overall Score</p>
                <p className="text-3xl font-bold" style={{ color: performanceLevel.color }}>
                  {Math.round(overallScore * 100)}%
                </p>
                <p className="text-xs text-gray-500">{performanceLevel.level}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="p-3 bg-purple-100 rounded-lg">
                <span className="text-2xl text-purple-600">💪</span>
              </div>
              <div className="ml-4">
                <p className="text-sm text-gray-600">Strengths</p>
                <p className="text-3xl font-bold text-gray-900">{analytics.strengths.length}</p>
                <p className="text-xs text-gray-500">Areas of excellence</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="p-3 bg-orange-100 rounded-lg">
                <span className="text-2xl text-orange-600">🎯</span>
              </div>
              <div className="ml-4">
                <p className="text-sm text-gray-600">Improvement Areas</p>
                <p className="text-3xl font-bold text-gray-900">{analytics.weaknesses.length}</p>
                <p className="text-xs text-gray-500">Focus points</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Performance Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Skills Radar Chart */}
        <Card>
          <CardHeader>
            <CardTitle>📊 Skills Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={skillsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis domain={[0, 100]} />
                <Tooltip formatter={(value) => [`${value.toFixed(1)}%`, 'Score']} />
                <Bar dataKey="value" fill="#3B82F6" radius={[4, 4, 0, 0]}>
                  {skillsData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            
            <div className="mt-4 space-y-2">
              {skillsData.map((skill, index) => (
                <div key={index} className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div 
                      className="w-3 h-3 rounded-full mr-2" 
                      style={{ backgroundColor: skill.color }}
                    ></div>
                    <span className="text-sm font-medium">{skill.name}</span>
                  </div>
                  <span className="text-sm font-semibold">{skill.value.toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Strengths and Weaknesses */}
        <Card>
          <CardHeader>
            <CardTitle>💪 Performance Analysis</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-semibold text-green-600 mb-3">✅ Your Strengths</h3>
                {analytics.strengths.length > 0 ? (
                  <div className="space-y-2">
                    {analytics.strengths.map((strength, index) => (
                      <div key={index} className="flex items-center p-3 bg-green-50 rounded-lg">
                        <span className="text-green-600 mr-3">✓</span>
                        <span className="text-green-800 font-medium">{strength}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">Complete more interviews to identify strengths</p>
                )}
              </div>

              <div>
                <h3 className="text-lg font-semibold text-orange-600 mb-3">🎯 Areas to Improve</h3>
                {analytics.weaknesses.length > 0 ? (
                  <div className="space-y-2">
                    {analytics.weaknesses.map((weakness, index) => (
                      <div key={index} className="flex items-center p-3 bg-orange-50 rounded-lg">
                        <span className="text-orange-600 mr-3">→</span>
                        <span className="text-orange-800 font-medium">{weakness}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">Great! No major weaknesses identified</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Performance Trend */}
      {analytics.improvement_trend && analytics.improvement_trend.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>📈 Performance Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={analytics.improvement_trend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="interview_batch" label={{ value: 'Interview Sessions', position: 'insideBottom', offset: -10 }} />
                <YAxis domain={[0, 1]} tickFormatter={(value) => `${Math.round(value * 100)}%`} />
                <Tooltip 
                  formatter={(value, name) => [`${Math.round(value * 100)}%`, name.charAt(0).toUpperCase() + name.slice(1)]}
                  labelFormatter={(label) => `Session ${label}`}
                />
                <Legend />
                <Line 
                  type="monotone" 
                  dataKey="confidence" 
                  stroke="#3B82F6" 
                  strokeWidth={3}
                  dot={{ fill: '#3B82F6', strokeWidth: 2, r: 4 }}
                  name="Confidence"
                />
                <Line 
                  type="monotone" 
                  dataKey="clarity" 
                  stroke="#10B981" 
                  strokeWidth={3}
                  dot={{ fill: '#10B981', strokeWidth: 2, r: 4 }}
                  name="Clarity"
                />
                <Line 
                  type="monotone" 
                  dataKey="technical" 
                  stroke="#F59E0B" 
                  strokeWidth={3}
                  dot={{ fill: '#F59E0B', strokeWidth: 2, r: 4 }}
                  name="Technical"
                />
              </LineChart>
            </ResponsiveContainer>
            
            <div className="mt-4 text-sm text-gray-600">
              <p>📊 This chart shows your performance improvement across your recent interview sessions.</p>
              <p>👀 Track your progress over time to identify patterns and improvements.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Detailed Insights */}
      <Card>
        <CardHeader>
          <CardTitle>🔍 Detailed Insights & Recommendations</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-3">📝 Performance Summary</h3>
              <div className="space-y-3">
                <div className="p-4 bg-gray-50 rounded-lg">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium text-gray-700">Confidence Level</span>
                    <span className="text-blue-600 font-bold">{Math.round(analytics.avg_confidence * 100)}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300" 
                      style={{ width: `${analytics.avg_confidence * 100}%` }}
                    ></div>
                  </div>
                </div>

                <div className="p-4 bg-gray-50 rounded-lg">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium text-gray-700">Communication Clarity</span>
                    <span className="text-green-600 font-bold">{Math.round(analytics.avg_clarity * 100)}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-green-600 h-2 rounded-full transition-all duration-300" 
                      style={{ width: `${analytics.avg_clarity * 100}%` }}
                    ></div>
                  </div>
                </div>

                <div className="p-4 bg-gray-50 rounded-lg">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium text-gray-700">Technical Accuracy</span>
                    <span className="text-orange-600 font-bold">{Math.round(analytics.avg_technical_accuracy * 100)}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-orange-600 h-2 rounded-full transition-all duration-300" 
                      style={{ width: `${analytics.avg_technical_accuracy * 100}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-3">💡 Personalized Recommendations</h3>
              <div className="space-y-3">
                {analytics.avg_confidence < 0.7 && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <h4 className="font-semibold text-blue-900">Build Confidence</h4>
                    <p className="text-sm text-blue-800 mt-1">
                      Practice speaking with conviction. Avoid uncertain phrases like "I think" or "maybe".
                    </p>
                  </div>
                )}

                {analytics.avg_clarity < 0.7 && (
                  <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                    <h4 className="font-semibold text-green-900">Improve Clarity</h4>
                    <p className="text-sm text-green-800 mt-1">
                      Structure your answers clearly. Use simple sentences and logical flow.
                    </p>
                  </div>
                )}

                {analytics.avg_technical_accuracy < 0.6 && (
                  <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                    <h4 className="font-semibold text-orange-900">Enhance Technical Skills</h4>
                    <p className="text-sm text-orange-800 mt-1">
                      Include more relevant technical keywords and demonstrate deeper knowledge.
                    </p>
                  </div>
                )}

                {overallScore >= 0.8 && (
                  <div className="p-4 bg-purple-50 border border-purple-200 rounded-lg">
                    <h4 className="font-semibold text-purple-900">Excellent Performance!</h4>
                    <p className="text-sm text-purple-800 mt-1">
                      Keep up the great work! Consider practicing advanced interview scenarios.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Action Items */}
      <Card>
        <CardHeader>
          <CardTitle>🎯 Next Steps</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-indigo-50 rounded-lg border border-indigo-200">
              <h3 className="font-semibold text-indigo-900">Continue Practicing</h3>
              <p className="text-sm text-indigo-700 mt-1 mb-3">
                Regular practice leads to consistent improvement
              </p>
              <button className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm hover:bg-indigo-700">
                Start New Interview
              </button>
            </div>

            <div className="p-4 bg-green-50 rounded-lg border border-green-200">
              <h3 className="font-semibold text-green-900">Analyze Resume</h3>
              <p className="text-sm text-green-700 mt-1 mb-3">
                Optimize your resume for better ATS scores
              </p>
              <button className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700">
                Upload Resume
              </button>
            </div>

            <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
              <h3 className="font-semibold text-purple-900">Group Discussion</h3>
              <p className="text-sm text-purple-700 mt-1 mb-3">
                Practice with peers for better communication
              </p>
              <button className="px-4 py-2 bg-purple-600 text-white rounded-md text-sm hover:bg-purple-700">
                Join Discussion
              </button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Analytics;