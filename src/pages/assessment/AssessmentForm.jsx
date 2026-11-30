import React, { useState, useEffect, useCallback } from "react";
import Meta from "../../components/common/Meta";
import PageHeader from "../../components/common/PageHeader";
import { Save, Check, RefreshCcw, Lock } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import assessmentService from "../../services/assessmentService";
import { toast } from "sonner";
import { getErrorMessage } from "../../lib/utils/errorUtils";
import { useAuth } from "../../context/AuthContext";
import { ASSESSMENT_TYPES, QUESTION_COUNTS, QUESTION_CHOICES } from "../../lib/constants";
import { Button } from "../../components/ui/Button";

const InputField = ({ label, value, onChange, placeholder, required, errorMessage }) => (
    <div>
        <label className="block text-sm font-semibold text-slate-700 mb-2">
            {label} {required && <span className="text-red-500">*</span>}
        </label>
        <input
            type="text"
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            className={`w-full h-11 px-4 rounded-xl bg-slate-50/50 border ${errorMessage ? 'border-red-500' : 'border-slate-200'} focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-slate-600 text-sm`}
        />
        {errorMessage && <span className="text-red-500 text-xs mt-1 block">{errorMessage}</span>}
    </div>
);

const SelectField = ({ label, value, onChange, options, loading, placeholder, required, errorMessage, disabled = false, helperText = "" }) => (
    <div>
        <label className="block text-sm font-semibold text-slate-700 mb-2">
            {label} {required && <span className="text-red-500">*</span>}
        </label>
        <select
            value={value}
            onChange={onChange}
            disabled={disabled}
            className={`w-full h-11 px-4 rounded-xl bg-slate-50/50 border ${errorMessage ? 'border-red-500' : 'border-slate-200'} focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-slate-600 text-sm disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed`}
        >
            <option value="">{placeholder}</option>
            {loading ? (
                <option disabled>Loading...</option>
            ) : (
                options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                        {opt.label}
                    </option>
                ))
            )}
        </select>
        {helperText && <span className="text-slate-500 text-xs mt-1 block">{helperText}</span>}
        {errorMessage && <span className="text-red-500 text-xs mt-1 block">{errorMessage}</span>}
    </div>
);
const AssessmentForm = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const courseIdParam = searchParams.get('course_id');
    const typeOfTestParam = searchParams.get('type_of_test');
    const initialTypeOfTest = ["1", "2", "3"].includes(String(typeOfTestParam))
        ? String(typeOfTestParam)
        : "3";
    const isEdit = Boolean(id);
    const { user } = useAuth();
    const isTrainer = user?.role?.toLowerCase() === 'trainer';
    const backUrl = isTrainer ? '/trainer-assessments' : '/assessment/assessments';

    const [formData, setFormData] = useState({
        title: "",
        course_id: courseIdParam || "",
        type_of_test: initialTypeOfTest,
        candidate_ids: "",
        num_of_questions: "10",
        questions_choice: "auto",
        question_ids: "",
    });

    const [courses, setCourses] = useState([]);
    const [candidates, setCandidates] = useState([]);
    const [questions, setQuestions] = useState([]);
    const [selectedCandidates, setSelectedCandidates] = useState([]);
    const [selectedQuestions, setSelectedQuestions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [formErrors, setFormErrors] = useState({});
    const [loadingCourses, setLoadingCourses] = useState(false);
    const [loadingCandidates, setLoadingCandidates] = useState(false);
    const [loadingQuestions, setLoadingQuestions] = useState(false);
    const [autoSelectionDisabled, setAutoSelectionDisabled] = useState(false);
    const [submissionCount, setSubmissionCount] = useState(null);
    const [hasSubmissions, setHasSubmissions] = useState(false);
    const [loadedCourseName, setLoadedCourseName] = useState("");
    const isStructureLocked = isEdit && hasSubmissions;


    const loadCourses = useCallback(async (typeOfTest, assessmentId = null) => {
        setLoadingCourses(true);
        try {
            const response = await assessmentService.getActiveCourses(typeOfTest, assessmentId);
            setCourses(response.data || []);
        } catch (error) {
            console.error("Failed to load courses:", error);
        } finally {
            setLoadingCourses(false);
        }
    }, []);


    const loadCandidates = useCallback(async (courseId) => {
        if (!courseId) {
            setCandidates([]);
            return;
        }
        setLoadingCandidates(true);
        try {
            const response = await assessmentService.getCandidatesByCourse(courseId);
            setCandidates(response.data || []);
        } catch (error) {
            console.error("Failed to load candidates:", error);
        } finally {
            setLoadingCandidates(false);
        }
    }, []);


    const loadQuestions = useCallback(async (courseId, typeOfTest) => {
        if (!courseId) {
            setQuestions([]);
            return [];
        }
        setLoadingQuestions(true);
        try {
            const response = await assessmentService.getQuestionsByCourse(courseId, typeOfTest);
            const loadedQuestions = response.data || [];
            setQuestions(loadedQuestions);
            return loadedQuestions;
        } catch (error) {
            console.error("Failed to load questions:", error);
            setQuestions([]);
            return [];
        } finally {
            setLoadingQuestions(false);
        }
    }, []);

    useEffect(() => {
        if (!isEdit) {
            loadCourses(formData.type_of_test);
            
            if (courseIdParam && formData.type_of_test) {
                loadCandidates(courseIdParam);
                loadQuestions(courseIdParam, formData.type_of_test).then(loadedQuestions => {
                    const hasQuestions = loadedQuestions.length > 0;
                    setAutoSelectionDisabled(!hasQuestions);
                    setFormData((prev) => ({
                        ...prev,
                        questions_choice: hasQuestions ? "auto" : "manual",
                    }));
                });
            }
        }
    }, [isEdit, formData.type_of_test, loadCourses, courseIdParam, loadCandidates, loadQuestions]);

    useEffect(() => {
        if (isEdit) {
            const loadAssessment = async () => {
                try {
                    const response = await assessmentService.getAssessmentById(id);
                    const data = response.data;
                    if (data.submission_count !== undefined && data.submission_count !== null) {
                        const count = Number(data.submission_count || 0);
                        setSubmissionCount(count);
                        setHasSubmissions(count > 0);
                    } else if (!isTrainer) {
                        const subRes = await assessmentService
                            .getAssessmentSubmissions(id, { page: 1, limit: 1 })
                            .catch(() => null);
                        const hasAny =
                            Number(subRes?.totalCount ?? subRes?.total ?? 0) > 0 ||
                            (Array.isArray(subRes?.data) && subRes.data.length > 0);
                        const exact = subRes?.totalCount ?? subRes?.total ?? null;
                        setSubmissionCount(exact !== null ? Number(exact) : null);
                        setHasSubmissions(hasAny);
                    }
                    setLoadedCourseName(data.course_name || "");
                    setFormData({
                        title: data.title,
                        course_id: data.course_id,
                        type_of_test: data.type_of_test,
                        candidate_ids: data.candidate_ids || "",
                        num_of_questions: String(data.num_of_questions),
                        questions_choice: data.questions_choice || "auto",
                        question_ids: data.question_ids || "",
                    });


                    await loadCourses(data.type_of_test, id);
                    if (data.course_id) {
                        await loadCandidates(data.course_id);
                        const loadedQuestions = await loadQuestions(data.course_id, data.type_of_test);
                        const hasQuestions = loadedQuestions.length > 0;
                        setAutoSelectionDisabled(!hasQuestions);
                        if (!hasQuestions && (data.questions_choice || "auto") === "auto") {
                            setFormData((prev) => ({
                                ...prev,
                                questions_choice: "manual",
                            }));
                        }
                    }


                    if (data.candidate_ids) {
                        setSelectedCandidates(data.candidate_ids.split(",").filter(Boolean));
                    }


                    if (data.question_ids) {
                        setSelectedQuestions(data.question_ids.split(",").filter(Boolean));
                    }
                } catch (error) {
                    toast.error(getErrorMessage(error, "Failed to load assessment data."));
                    navigate(backUrl);
                }
            };
            loadAssessment();
        }
    }, [id, isEdit, isTrainer, backUrl, loadCandidates, loadCourses, loadQuestions, navigate]);

    const handleTypeOfTestChange = async (value) => {
        if (isStructureLocked) {
            if (String(value) !== String(formData.type_of_test)) {
                toast.warning("Assessment type cannot be changed because candidates have already submitted this assessment. Please create a new assessment instead.");
            }
            return;
        }
        setFormData((prev) => ({
            ...prev,
            type_of_test: value,
            question_ids: "",
        }));
        setSelectedQuestions([]);
        loadCourses(value, isEdit ? id : null);

        if (formData.course_id) {
            const loadedQuestions = await loadQuestions(formData.course_id, value);
            const hasQuestions = loadedQuestions.length > 0;

            setAutoSelectionDisabled(!hasQuestions);
            setFormData((prev) => ({
                ...prev,
                questions_choice: hasQuestions ? "auto" : "manual",
            }));

            if (!hasQuestions) {
                toast.warning("No questions are available for this course and test type. Please use manual selection.");
            }
        } else {
            setQuestions([]);
            setAutoSelectionDisabled(false);
        }
    };

    const handleCourseChange = async (courseId) => {
        if (isStructureLocked) {
            toast.warning("Course cannot be changed because candidates have already submitted this assessment.");
            return;
        }
        setFormData((prev) => ({
            ...prev,
            course_id: courseId,
            candidate_ids: "",
            question_ids: "",
        }));
        setSelectedCandidates([]);
        setSelectedQuestions([]);
        if (courseId) {
            loadCandidates(courseId);
            const loadedQuestions = await loadQuestions(courseId, formData.type_of_test);
            const hasQuestions = loadedQuestions.length > 0;

            setAutoSelectionDisabled(!hasQuestions);
            setFormData((prev) => ({
                ...prev,
                questions_choice: hasQuestions ? "auto" : "manual",
            }));

            if (!hasQuestions) {
                toast.warning("No questions are available for this course and test type. Please use manual selection.");
            }
        } else {
            setCandidates([]);
            setQuestions([]);
            setAutoSelectionDisabled(false);
        }
    };

    const handleCandidateToggle = (candidateId) => {
        setSelectedCandidates((prev) => {
            if (prev.includes(candidateId)) {
                return prev.filter((id) => id !== candidateId);
            }
            return [...prev, candidateId];
        });
    };

    const handleQuestionToggle = (questionId) => {
        setSelectedQuestions((prev) => {
            if (prev.includes(questionId)) {
                return prev.filter((id) => id !== questionId);
            }
            return [...prev, questionId];
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const errors = {};
        if (!formData.title.trim()) {
            errors.title = "Assessment title is required";
        }
        if (!formData.course_id) {
            errors.course_id = "Course is required";
        }

        if (formData.questions_choice === "manual") {
            const numQ = parseInt(formData.num_of_questions);
            if (selectedQuestions.length < numQ) {
                toast.error(`Please select at least ${numQ} questions.`);
                return;
            }
        }

        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }
        setFormErrors({});

        setLoading(true);
        try {
            const payload = {
                ...formData,
                candidate_ids: formData.type_of_test === "3"
                    ? selectedCandidates.join(",")
                    : "",
                question_ids: formData.questions_choice === "manual"
                    ? selectedQuestions.join(",")
                    : "",
            };

            if (isEdit) {
                await assessmentService.updateAssessment(id, payload);
            } else {
                await assessmentService.createAssessment(payload);
            }
            toast.success(isEdit ? "Assessment updated successfully." : "Assessment created successfully.");
            navigate(backUrl);
        } catch (error) {
            toast.error(getErrorMessage(error, isEdit ? "Failed to update assessment." : "Failed to create assessment."));
        } finally {
            setLoading(false);
        }
    };

    const courseOptions = courses.map(c => ({
        value: c.id,
        label: c.course_code ? `${c.course_name} (${c.course_code})` : c.course_name,
    }));
    if (
        isEdit &&
        formData.course_id &&
        !courseOptions.some((opt) => String(opt.value) === String(formData.course_id))
    ) {
        courseOptions.unshift({
            value: formData.course_id,
            label: loadedCourseName || "Current Course",
        });
    }

    return (
        <div className="space-y-6">
            <Meta title={isEdit ? "Edit Assessment" : "Add Assessment"} />

            <PageHeader
                title={isEdit ? 'Edit Assessment' : 'New Assessment'}
                subtitle={isEdit ? 'Update assessment details and configuration' : 'Configure and publish a new assessment'}
                compact={true}
                backTo={backUrl}
            />
        <div className="flex-1 overflow-y-auto w-full bg-slate-50">
            

            <form onSubmit={handleSubmit} noValidate className="p-8 max-w-[1600px] mx-auto space-y-8">
                {isStructureLocked && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <Lock className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                            <div>
                                <p className="text-sm font-semibold text-amber-900">
                                    Course and Assessment Type are locked
                                    {submissionCount !== null
                                        ? ` (${submissionCount} submission${submissionCount === 1 ? "" : "s"} recorded)`
                                        : " (candidate submissions recorded)"}
                                </p>
                                <p className="text-xs text-amber-700 mt-0.5">
                                    Changing the test type after participants have submitted would shift their marks into the wrong section. To add a new Pre or Post Course assessment, create a separate assessment.
                                </p>
                            </div>
                        </div>
                        {formData.course_id && String(formData.type_of_test) === "1" && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => navigate(`${backUrl}/add?course_id=${formData.course_id}&type_of_test=2`)}
                                className="shrink-0 border-amber-300 text-amber-900 hover:bg-amber-100"
                            >
                                Create Post-Course Assessment
                            </Button>
                        )}
                    </div>
                )}

                {/* 1. Basic Details Card */}
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                    <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
                        <span className="w-1 h-6 bg-blue-600 rounded-full"></span>
                        Basic Information
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <InputField
                            label="Assessment Title"
                            value={formData.title}
                            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                            placeholder="e.g. Final Certification Exam 2024"
                            required
                            errorMessage={formErrors.title}
                        />
                        <SelectField
                            label="Course"
                            value={formData.course_id}
                            onChange={(e) => handleCourseChange(e.target.value)}
                            placeholder="Select a course..."
                            loading={loadingCourses}
                            required
                            errorMessage={formErrors.course_id}
                            disabled={isStructureLocked}
                            helperText={isStructureLocked ? "Locked because submissions already exist." : ""}
                            options={courseOptions}
                        />
                    </div>
                </div>

                {/* 2. Configuration Card */}
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                    <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
                        <span className="w-1 h-6 bg-purple-600 rounded-full"></span>
                        Configuration
                    </h3>

                    <div className="space-y-8">
                        {/* Type of Test Selection */}
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-3">
                                Assessment Type <span className="text-red-500">*</span>
                                {isStructureLocked && (
                                    <span className="ml-2 text-xs font-normal text-amber-700">
                                        (Locked after submissions)
                                    </span>
                                )}
                            </label>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {ASSESSMENT_TYPES.map((opt) => (
                                    <div
                                        key={opt.value}
                                        onClick={() => handleTypeOfTestChange(opt.value)}
                                        className={`rounded-xl border-2 p-4 transition-all ${isStructureLocked && formData.type_of_test !== opt.value ? 'cursor-not-allowed opacity-55' : isStructureLocked ? 'cursor-not-allowed' : 'cursor-pointer hover:shadow-md'} ${formData.type_of_test === opt.value
                                            ? 'border-blue-600 bg-blue-50/50'
                                            : 'border-slate-100 bg-slate-50/50 hover:border-blue-200'
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${formData.type_of_test === opt.value ? 'border-blue-600' : 'border-slate-300'
                                                }`}>
                                                {formData.type_of_test === opt.value && <div className="w-2.5 h-2.5 rounded-full bg-blue-600"></div>}
                                            </div>
                                            <span className={`font-semibold ${formData.type_of_test === opt.value ? 'text-blue-700' : 'text-slate-600'}`}>
                                                {opt.label}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Number of Questions */}
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-3">
                                Number of Questions
                            </label>
                            <div className="flex flex-wrap gap-3">
                                {QUESTION_COUNTS.map((val) => (
                                    <div
                                        key={val}
                                        onClick={() => setFormData({ ...formData, num_of_questions: val })}
                                        className={`cursor-pointer px-4 py-2 rounded-lg border transition-all ${formData.num_of_questions === val
                                            ? 'bg-blue-600 text-white border-blue-600 shadow-md'
                                            : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                                            }`}
                                    >
                                        <span className="font-medium">{val} Questions</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Questions Choice (Auto vs Manual) */}
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-3">
                                Question Selection Method
                            </label>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {QUESTION_CHOICES.map((opt) => (
                                    <div
                                        key={opt.value}
                                        onClick={() => {
                                            if (opt.value === "auto" && autoSelectionDisabled) {
                                                toast.warning("Auto selection is unavailable because no matching questions were found for this course.");
                                                return;
                                            }
                                            setFormData({ ...formData, questions_choice: opt.value });
                                        }}
                                        className={`rounded-xl border-2 p-4 transition-all flex items-center gap-3 ${opt.value === "auto" && autoSelectionDisabled
                                            ? 'cursor-not-allowed opacity-60 border-slate-200 bg-slate-100'
                                            : 'cursor-pointer'
                                            } ${formData.questions_choice === opt.value
                                            ? 'border-indigo-600 bg-indigo-50/50'
                                            : 'border-slate-100 bg-slate-50/50 hover:border-indigo-200'
                                            }`}
                                    >
                                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${formData.questions_choice === opt.value ? 'border-indigo-600' : 'border-slate-300'
                                            }`}>
                                            {formData.questions_choice === opt.value && <div className="w-2.5 h-2.5 rounded-full bg-indigo-600"></div>}
                                        </div>
                                        <div>
                                            <span className={`block font-semibold ${formData.questions_choice === opt.value ? 'text-indigo-700' : 'text-slate-700'}`}>
                                                {opt.label}
                                            </span>
                                            <span className="text-xs text-slate-500">
                                                {opt.value === 'auto'
                                                    ? autoSelectionDisabled
                                                        ? 'Unavailable because no matching questions were found'
                                                        : 'System randomly selects questions'
                                                    : 'Manually pick specific questions'}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* 3. Selection Card (Candidates & Manual Questions) */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                    {/* Candidates Selection */}
                    {formData.type_of_test === "3" && (
                        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col h-[500px]">
                            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                                <span className="w-1 h-6 bg-green-500 rounded-full"></span>
                                Select Candidates
                                <span className="ml-auto text-xs font-normal bg-slate-100 text-slate-600 px-2 py-1 rounded-full">
                                    {selectedCandidates.length} Selected
                                </span>
                            </h3>

                            <div className="flex-1 overflow-y-auto border border-slate-100 rounded-xl bg-slate-50/50 p-2 space-y-1">
                                {loadingCandidates ? (
                                    <div className="flex items-center justify-center h-full text-slate-400 text-sm">Loading candidates...</div>
                                ) : candidates.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center h-full text-slate-400 text-sm">
                                        <p>{formData.course_id ? "No candidates found" : "Select a course first"}</p>
                                    </div>
                                ) : (
                                    candidates.map((c) => (
                                        <div
                                            key={c.id}
                                            onClick={() => handleCandidateToggle(c.id)}
                                            className={`p-3 rounded-lg cursor-pointer flex items-center gap-3 transition-all border ${selectedCandidates.includes(c.id)
                                                ? 'bg-blue-50 border-blue-200 shadow-sm'
                                                : 'bg-white border-transparent hover:border-slate-200 hover:bg-slate-50'
                                                }`}
                                        >
                                            <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${selectedCandidates.includes(c.id) ? 'bg-blue-600 border-blue-600' : 'border-slate-300 bg-white'
                                                }`}>
                                                {selectedCandidates.includes(c.id) && <Check size={12} className="text-white" />}
                                            </div>
                                            <span className={`text-sm ${selectedCandidates.includes(c.id) ? 'text-blue-700 font-medium' : 'text-slate-600'}`}>
                                                {c.candidate_name}
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {/* Manual Question Selection */}
                    {formData.questions_choice === "manual" && (
                        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col h-[500px] xl:col-span-1 col-span-1">
                            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                                <span className="w-1 h-6 bg-orange-500 rounded-full"></span>
                                Select Questions
                                <span className={`ml-auto text-xs font-normal px-2 py-1 rounded-full ${selectedQuestions.length >= parseInt(formData.num_of_questions)
                                    ? 'bg-green-100 text-green-700'
                                    : 'bg-orange-100 text-orange-700'
                                    }`}>
                                    {selectedQuestions.length} / {formData.num_of_questions} Selected
                                </span>
                            </h3>

                            <div className="flex-1 overflow-y-auto border border-slate-100 rounded-xl bg-slate-50/50 p-2 space-y-1">
                                {loadingQuestions ? (
                                    <div className="flex items-center justify-center h-full text-slate-400 text-sm">Loading questions...</div>
                                ) : questions.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center h-full text-slate-400 text-sm">
                                        <p>{formData.course_id ? "No questions found" : "Select a course first"}</p>
                                    </div>
                                ) : (
                                    questions.map((q) => (
                                        <div
                                            key={q.id}
                                            onClick={() => handleQuestionToggle(q.id)}
                                            className={`p-3 rounded-lg cursor-pointer flex items-start gap-3 transition-all border ${selectedQuestions.includes(q.id)
                                                ? 'bg-indigo-50 border-indigo-200 shadow-sm'
                                                : 'bg-white border-transparent hover:border-slate-200 hover:bg-slate-50'
                                                }`}
                                        >
                                            <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors mt-0.5 shrink-0 ${selectedQuestions.includes(q.id) ? 'bg-indigo-600 border-indigo-600' : 'border-slate-300 bg-white'
                                                }`}>
                                                {selectedQuestions.includes(q.id) && <Check size={12} className="text-white" />}
                                            </div>
                                            <span className={`text-sm ${selectedQuestions.includes(q.id) ? 'text-indigo-700 font-medium' : 'text-slate-600'}`}>
                                                {q.question}
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <div className="sticky bottom-0 z-10 bg-white border-t border-slate-200 p-4 sm:p-6 -mx-8 -mb-8 flex justify-end shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] mt-8 rounded-b-xl">
                    <div className="flex gap-4 w-full sm:w-auto">
                        <button
                            type="button"
                            onClick={() => navigate(backUrl)}
                            className="w-full sm:w-auto px-6 py-2.5 rounded-xl font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all text-sm"
                        >
                            Cancel
                        </button>
                        <Button
                            type="submit"
                            disabled={loading}
                            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-gradient-to-r from-[#0060AA] to-[#004E8A] hover:opacity-90 text-white px-8 py-2.5 rounded-xl font-semibold shadow-lg shadow-blue-500/25 transition-all active:scale-95 disabled:opacity-70 text-sm"
                        >
                            {loading ? (
                                <RefreshCcw className="w-4 h-4 animate-spin" />
                            ) : (
                                <Save className="w-4 h-4" />
                            )}
                            <span>{isEdit ? "Update Assessment" : "Save Assessment"}</span>
                        </Button>
                    </div>
                </div>
            </form>
        </div>
        </div>
    );
};

export default AssessmentForm;


