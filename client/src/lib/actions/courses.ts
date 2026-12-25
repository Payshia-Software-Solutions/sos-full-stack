
import { LMS_API_URL } from "@/lib/config";
import type { Course, ApiCourseResponse, Batch, ParentCourse, ApiCourse, BatchSchedule, EducationalQualification } from '../types';

const QA_API_BASE_URL = LMS_API_URL;

export const getCourses = async (): Promise<Course[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/course`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch courses' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    const apiResponse: ApiCourseResponse = await response.json();

    return Object.values(apiResponse).map(courseDetails => ({
        id: courseDetails.id,
        name: courseDetails.course_name,
        courseCode: courseDetails.course_code,
        course_img: courseDetails.course_img,
        whatsapp_link: courseDetails.whatsapp_link,
    }));
};

export const getBatches = async (): Promise<Batch[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/course`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch courses' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    const apiResponse: ApiCourseResponse = await response.json();

    return Object.values(apiResponse).map(courseDetails => ({
        id: courseDetails.id,
        name: courseDetails.course_name,
        parent_course_id: courseDetails.parent_course_id,
        courseCode: courseDetails.course_code,
        description: courseDetails.course_description,
        duration: courseDetails.course_duration,
        fee: courseDetails.course_fee,
        registration_fee: courseDetails.registration_fee,
        enroll_key: courseDetails.enroll_key,
        course_img: courseDetails.course_img,
        certification: courseDetails.certification,
        mini_description: courseDetails.mini_description,
        criteria_list: courseDetails.criteria_list,
        whatsapp_link: courseDetails.whatsapp_link,
        completion_date: courseDetails.completion_date ?? null,
    }));
};

export const createBatch = async (batchData: Omit<Batch, 'id'> & { instructor_id?: string }): Promise<Batch> => {
     const payload = {
        course_name: batchData.name,
        parent_course_id: batchData.parent_course_id,
        course_code: batchData.courseCode,
        instructor_id: (batchData as any).instructor_id || 'Dr. H.M.D.K. FONSEKA',
        course_description: batchData.description || '',
        course_duration: batchData.duration || '',
        course_fee: batchData.fee ?? 0,
        registration_fee: batchData.registration_fee ?? 0,
        enroll_key: batchData.enroll_key || '',
        course_img: batchData.course_img || '',
        certification: batchData.certification || '',
        mini_description: batchData.mini_description || '',
        criteria_list: batchData.criteria_list || null,
        whatsapp_link: batchData.whatsapp_link || null,
        allowed_schedules: (batchData as any).allowed_schedules || null,
        allowed_qualifications: (batchData as any).allowed_qualifications || null,
    };
    const response = await fetch(`${QA_API_BASE_URL}/course`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || errorData?.message || `Failed to create batch (Status ${response.status})`);
    }
    return response.json();
};

export const updateBatch = async (id: string, batchData: Partial<Omit<Batch, 'id'>> & { instructor_id?: string }): Promise<Batch> => {
    const payload = {
        course_name: batchData.name,
        parent_course_id: batchData.parent_course_id,
        course_code: batchData.courseCode,
        instructor_id: (batchData as any).instructor_id || 'Dr. H.M.D.K. FONSEKA',
        course_description: batchData.description,
        course_duration: batchData.duration,
        course_fee: batchData.fee,
        registration_fee: batchData.registration_fee,
        enroll_key: batchData.enroll_key,
        course_img: batchData.course_img,
        certification: batchData.certification,
        mini_description: batchData.mini_description,
        criteria_list: batchData.criteria_list,
        whatsapp_link: batchData.whatsapp_link,
        allowed_schedules: (batchData as any).allowed_schedules,
        allowed_qualifications: (batchData as any).allowed_qualifications,
        // Only sent when the form has it, so the server keeps the stored date otherwise
        ...(batchData.completion_date !== undefined ? { completion_date: batchData.completion_date || null } : {}),
    };
    const response = await fetch(`${QA_API_BASE_URL}/course/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || errorData?.message || 'Failed to update batch');
    }
    return response.json();
};

export const deleteBatch = async (id: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/course/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete batch');
};

// Parent Course API functions
export const getParentCourseList = async (): Promise<ParentCourse[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/parent-main-course`);
    if (!response.ok) throw new Error('Failed to fetch parent course list');
    return response.json();
}

export const getParentCourses = async (): Promise<ParentCourse[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/parent-main-course`);
    if (!response.ok) {
        throw new Error('Failed to fetch parent courses');
    }
    const json = await response.json();
    // API returns { data: [...], Count: N } or a plain array
    return Array.isArray(json) ? json : (json.data ?? []);
}

export const getParentCourse = async (id: string): Promise<ParentCourse> => {
    const response = await fetch(`${QA_API_BASE_URL}/parent-main-course/${id}`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch course' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const getBatchByCode = async (code: string): Promise<ApiCourse> => {
    const response = await fetch(`${QA_API_BASE_URL}/course/code/${code}`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Failed to fetch course for code ${code}` }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    const apiResponse: ApiCourseResponse = await response.json();
    if (!apiResponse[code]) {
      throw new Error(`Course with code ${code} not found in API response.`);
    }
    return apiResponse[code];
};

export const getParentCourseById = async (id: string): Promise<ParentCourse> => {
    const response = await fetch(`${QA_API_BASE_URL}/parent-main-course/${id}`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Failed to fetch parent course for id ${id}` }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const createParentCourse = async (courseData: Omit<ParentCourse, 'id'>): Promise<ParentCourse> => {
    const response = await fetch(`${QA_API_BASE_URL}/parent-main-course`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(courseData),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create parent course.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const updateParentCourse = async (id: string, courseData: Partial<Omit<ParentCourse, 'id'>>): Promise<ParentCourse> => {
    const response = await fetch(`${QA_API_BASE_URL}/parent-main-course/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(courseData),
    });
     if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update parent course.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const deleteParentCourse = async (id: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/parent-main-course/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete parent course.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
};

export const getDeliverySettingsForCourse = async (courseCode: string): Promise<any[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/delivery-settings/by-course/${courseCode}`);
    if (response.status === 404) return [];
    if (!response.ok) throw new Error('Failed to fetch delivery settings');
    return response.json();
}

export const getCourseContentTitles = async (courseCode: string): Promise<import('../types').CourseContent[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/course-content-titles/course/${courseCode}/`);
    if (response.status === 404) return [];
    if (!response.ok) throw new Error('Failed to fetch course content');
    return response.json();
}

export const getCourseContentModules = async (courseCode: string): Promise<import('../types').CourseContentModule[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/course-content/course/${courseCode}/`);
    if (response.status === 404) return [];
    if (!response.ok) throw new Error('Failed to fetch course content modules');
    return response.json();
}

export const createCourseContentModule = async (data: any): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/course-content`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to create course content module');
}

export const uploadCourseContentFile = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${QA_API_BASE_URL}/course-content/upload`, {
        method: 'POST',
        body: formData, // Do not set Content-Type, browser will automatically set it with boundary
    });
    
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to upload file');
    }
    
    const data = await response.json();
    return data.filePath;
}

export const updateCourseContentModule = async (id: string, data: any): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/course-content/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update course content module');
}

export const deleteCourseContentModule = async (id: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/course-content/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete course content module');
}

export const getCourseContentById = async (id: string): Promise<import('../types').CourseContent> => {
    const response = await fetch(`${QA_API_BASE_URL}/course-content-titles/${id}/`);
    if (!response.ok) throw new Error('Failed to fetch course content title');
    return response.json();
}

export const createCourseContent = async (data: any): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/course-content-titles/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to create course content');
}

export const updateCourseContent = async (id: string, data: any): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/course-content-titles/${id}/`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update course content');
}

export const deleteCourseContent = async (id: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/course-content-titles/${id}/`, {
        method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete course content');
}


export const getBatchSchedules = async (): Promise<BatchSchedule[]> => {
    try {
        const response = await fetch(`${QA_API_BASE_URL}/batch-schedules`);
        if (!response.ok) throw new Error('Failed to fetch batch schedules');
        return response.json();
    } catch (e) {
        return [];
    }
};

export const getEducationalQualifications = async (): Promise<EducationalQualification[]> => {
    try {
        const response = await fetch(`${QA_API_BASE_URL}/educational-qualifications`);
        if (!response.ok) throw new Error('Failed to fetch qualifications');
        return response.json();
    } catch (e) {
        return [];
    }
};
