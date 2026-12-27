"use client";

import { LMS_API_URL } from "@/lib/config";
import type { GamePatient, PrescriptionDetail, DispensingAnswer, CareSavedAnswer, FormSelectionData, TreatmentStartRecord, Instruction, ValidateAnswerPayload, ValidateAnswerResponse, SaveCounselingAnswerPayload, DispensingSubmissionStatus, MasterProduct, POSCorrectAnswer, POSSubmissionPayload, POSSubmissionStatus, RecoveryRecord, PrescriptionSubmissionPayload, MediMindItem, MediMindLevel, MediMindQuestion, MediMindAnswer, MediMindLevelQuestion, MediMindMedicineAnswer, MediMindLevelMedicine, MediMindStudentAnswer, MediMindStudentStats, WinPharmaLevel, WinPharmaTask, WinPharmaSubmission, WinPharmaSubmissionResults } from '../types';

export const QA_API_BASE_URL = LMS_API_URL;
const POS_IMAGE_BASE_URL = 'https://pos.payshia.com/uploads/product_images/';

export const getMasterProducts = async (): Promise<MasterProduct[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/master-products/`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch master products' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const createMasterProduct = async (data: { name: string; price: string }): Promise<{ message: string, id: string }> => {
    const numericPrice = parseFloat(data.price);
    if (isNaN(numericPrice)) {
        throw new Error("Invalid price provided.");
    }
    
    const payload = {
        product_code: `P${Date.now()}`,
        ProductName: data.name,
        DisplayName: data.name,
        PrintName: data.name,
        SectionID: 1,
        DepartmentID: 10,
        CategoryID: 10,
        BrandId: 1,
        UOMeasurement: "1",
        ReOderLevel: 0,
        LeadDays: 0,
        CostPrice: numericPrice,
        SellingPrice: numericPrice,
        MinimumPrice: numericPrice,
        WholesalePrice: numericPrice,
        ItemType: "Raw",
        ItemLocation: "4",
        ImagePath: "no-image.png",
        CreatedBy: "Admin",
        CreatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
        active_status: "1",
        GenericID: 0
    };

    const response = await fetch(`${QA_API_BASE_URL}/master-products/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create product' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};


export const updateMasterProduct = async ({ productId, name, price }: { productId: string, name: string, price: string }): Promise<{ message: string }> => {
    const response = await fetch(`${QA_API_BASE_URL}/master-products/${productId}/update-name-and-price/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name, price }),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update product' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }

    return response.json();
};

export const deleteMasterProduct = async (productId: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/master-products/${productId}`, {
        method: 'DELETE',
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete product' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
};


export const getCeylonPharmacyPrescriptions = async (studentId: string, courseCode: string): Promise<GamePatient[]> => {
    // If the admin user is passed, fetch all patients from the dedicated admin endpoint.
    if (studentId === 'admin-user') {
        const response = await fetch(`${QA_API_BASE_URL}/care-patients`);
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ message: 'Failed to fetch all game patients' }));
            throw new Error(errorData.message || `Request failed with status ${response.status}`);
        }
        return response.json();
    }

    // Otherwise, fetch per student for the student dashboard.
    const response = await fetch(`${QA_API_BASE_URL}/care-center-courses/student/${studentId}/course/${courseCode}`);
    if (response.status === 404) {
        return []; // No patients found for this course, return empty array
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch game prescriptions' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    const data = await response.json();
    
    if (typeof data === 'object' && data !== null && !data.error) {
        return Object.values(data).map((item: any) => ({
            ...item.patient,
            start_data: item.start_data 
        }));
    }
    
    return [];
};

export const deleteGamePatient = async (prescriptionId: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-patients/${prescriptionId}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete patient' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
};

export const getPatient = async (studentId: string, courseCode: string, patientId: string): Promise<GamePatient> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-center-courses/student/${studentId}/course/${courseCode}`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch game prescriptions' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    const data = await response.json();
    
    const patientDataEntry = Object.values(data).find((item: any) => item.patient?.prescription_id === patientId);

    if (!patientDataEntry || !(patientDataEntry as any).patient) {
        throw new Error("Patient not found in the response for the specified course and ID.");
    }
    
    const patientData = {
        ...(patientDataEntry as any).patient,
        start_data: (patientDataEntry as any).start_data,
    };
    
    return patientData;
};


export const getPrescriptionDetails = async (prescriptionId: string): Promise<PrescriptionDetail[]> => {
    if (!prescriptionId) return [];
    const response = await fetch(`${QA_API_BASE_URL}/care-content/pres-code/${prescriptionId}/`);
    if (response.status === 404) {
        return []; // No details found is a valid state.
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch prescription details' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    const data: Omit<PrescriptionDetail, 'pres_code'>[] = await response.json();
    // Manually add the pres_code to each item as the API doesn't include it in the array items
    return data.map(item => ({ ...item, pres_code: prescriptionId }));
}

export const deletePrescriptionContent = async (payload: { presCode: string; coverId: string; }): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-content/${payload.presCode}/${payload.coverId}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete drug.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
};

export const getDispensingAnswers = async (prescriptionId: string, coverId: string): Promise<DispensingAnswer | null> => {
    if (!prescriptionId || !coverId) {
        throw new Error("Prescription ID and Cover ID are required.");
    }
    const response = await fetch(`${QA_API_BASE_URL}/care-answers/pres-id/${prescriptionId}/cover-id/${coverId}/`);
    
    if (response.status === 404) {
        const errorData = await response.json().catch(() => null);
        if (errorData?.error === "Answer not found") {
            return null; // This is a valid case where answers haven't been submitted yet.
        }
    }
    
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch dispensing answers' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    const data = await response.json();
    // The API returns an array with a single object
    if (Array.isArray(data) && data.length > 0) {
        return data[0];
    }
    if (Array.isArray(data) && data.length === 0) {
        return null; // Treat empty array as not found
    }

    throw new Error("Invalid answer data format received from API.");
};

export const validateDispensingAnswer = async (payload: ValidateAnswerPayload): Promise<ValidateAnswerResponse> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-answer-submits/validate`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });
     if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to submit answers for validation' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
}

export const getDispensingSubmissionStatus = async (studentNumber: string, presCode: string, coverId: string): Promise<DispensingSubmissionStatus> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-answer-submits/check/${studentNumber}/${presCode}/${coverId}/`);
    if (!response.ok) {
         if(response.status === 404) {
            const errorData = await response.json();
            return { answer_id: null, error: errorData.error };
        }
        const errorData = await response.json().catch(() => ({ message: 'Failed to check submission status' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
};

export const getCounsellingSubmissionStatus = async (studentNumber: string, presCode: string, coverId: string): Promise<any[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-ins-answers/check/${studentNumber}/${presCode}/${coverId}/`);
    if (response.status === 404) {
        return [];
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to check counselling submission status' }));
        throw new Error(errorData.message || 'API Error');
    }
    const data = await response.json();
    // The API returns an error object if no submission is found, but a successful response is an array.
    if(data.error) {
        return [];
    }
    return Array.isArray(data) ? data : [];
};


export const getFormSelectionData = async (): Promise<FormSelectionData> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-answers/form-selection-data/`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch form selection data' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};


export const getTreatmentStartTime = async (studentId: string, presCode: string): Promise<TreatmentStartRecord | null> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-starts/student/${studentId}/pres-code/${presCode}/`);
    if (response.status === 404) {
        return null; // Not an error, just means treatment hasn't started
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch treatment start time' }));
        throw new Error(errorData.message || 'API error');
    }
    return response.json();
}

export const createTreatmentStartRecord = async (studentId: string, presCode: string): Promise<TreatmentStartRecord> => {
    const now = new Date();
    const srilankanTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Colombo' }));

    const year = srilankanTime.getFullYear();
    const month = String(srilankanTime.getMonth() + 1).padStart(2, '0');
    const day = String(srilankanTime.getDate()).padStart(2, '0');
    const hours = String(srilankanTime.getHours()).padStart(2, '0');
    const minutes = String(srilankanTime.getMinutes()).padStart(2, '0');
    const seconds = String(srilankanTime.getSeconds()).padStart(2, '0');

    const date = `${year}-${month}-${day}`;
    const time = `${hours}:${minutes}:${seconds}`;
    const dateTime = `${date} ${time}`;

    const payload = {
        student_id: studentId,
        PresCode: presCode,
        time: time,
        created_at: dateTime,
        patient_status: "Pending"
    };
    
    const response = await fetch(`${QA_API_BASE_URL}/care-starts/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to start treatment' }));
        throw new Error(errorData.message || 'API error');
    }
    return response.json();
};

export const recoverPatient = async (studentNumber: string, patientId: string): Promise<any> => {
    const payload = {
        student_number: studentNumber,
        patient_id: patientId,
    };
    const response = await fetch(`${QA_API_BASE_URL}/care-center-recoveries/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to recover patient.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }

    return response.json();
};

export const getRecoveredCount = async (studentNumber: string): Promise<RecoveryRecord[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-center-recoveries/student/${studentNumber}/`);
    if (response.status === 404) {
        return [];
    }
    if (!response.ok) {
        throw new Error('Failed to fetch recovery data');
    }
    return response.json();
};


export const updatePatientStatus = async (studentNumber: string, presCode: string): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-starts/student/${studentNumber}/patient/${presCode}/patient-status/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ patient_status: "Recovered" }),
    });
     if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update patient status' }));
        throw new Error(errorData.message || 'API error');
    }
    return response.json();
};


export const getAllCareInstructions = async (): Promise<Instruction[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-instructions-pre`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch all instructions' }));
        throw new Error(errorData.message || 'Failed to fetch all instructions');
    }
    return response.json();
};

export const getShuffledInstructions = async (presCode: string, coverId: string): Promise<Instruction[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-instructions/shuffled/pres-code/${presCode}/cover-id/${coverId}/`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch shuffled instructions' }));
        throw new Error(errorData.message || 'Failed to fetch shuffled instructions');
    }
    return response.json();
};

export const createCareInstruction = async (payload: { instruction: string; created_by: string; }): Promise<Instruction> => {
    const fullPayload = {
        ...payload,
        created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    };
    
    const response = await fetch(`${QA_API_BASE_URL}/care-instructions-pre/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullPayload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create instruction' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
};

export const updateCareInstruction = async (payload: Instruction): Promise<Instruction> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-instructions-pre/${payload.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
            instruction: payload.instruction,
            created_by: payload.created_by,
            created_at: payload.created_at,
        }),
    });
     if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update instruction' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
};

export const deleteCareInstruction = async (id: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-instructions-pre/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
         const errorData = await response.json().catch(() => ({ message: 'Failed to delete instruction' }));
        throw new Error(errorData.message || 'API Error');
    }
};

export const getCorrectInstructions = async (presCode: string, coverId: string): Promise<Instruction[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-instructions/pres-code/${presCode}/cover-id/${coverId}/`);
    if (response.status === 404) {
        return [];
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch correct instructions' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};


export const saveCounsellingInstructionsForDrug = async (payload: { pres_code: string; cover_id: string; instructions: number[] }): Promise<Instruction[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-instructions/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to save counselling instructions.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const saveCounsellingAnswer = async (payload: SaveCounselingAnswerPayload): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-ins-answers/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to save counselling answer.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const getPOSCorrectAmount = async (presCode: string): Promise<POSCorrectAnswer | null> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-payments/last/${presCode}`);
    if (response.status === 404) {
        return null;
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch correct POS amount.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const saveCorrectBillValue = async (payload: { PresCode: string, value: string }): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-payments/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            ...payload,
            created_at: new Date().toISOString(),
        }),
    });
     if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to save bill value.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const submitPOSAnswer = async (payload: POSSubmissionPayload): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-payment-answers/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to submit POS answer.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const getPOSSubmissionStatus = async (presCode: string, studentId: string): Promise<POSSubmissionStatus[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-payment-answers/correct/${presCode}/${studentId}`);
    if (response.status === 404) {
        return [];
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to check POS submission status' }));
        throw new Error(errorData.message || 'API Error');
    }
    const data = await response.json();
    return Array.isArray(data) ? data : [];
};

export const savePrescriptionContent = async (payload: { pres_code: string; cover_id: string; content: string }): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-content/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to save prescription content.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const saveOrUpdateDispensingAnswer = async (payload: Omit<DispensingAnswer, 'id' | 'created_at'> & { answer_id?: string }): Promise<any> => {
    const endpoint = `${QA_API_BASE_URL}/care-answers/`;
    const method = 'POST';

    const response = await fetch(endpoint, {
        method: method,
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Failed to save or update dispensing answer.` }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }

    return response.json();
};


export const savePrescription = async (prescriptionPayload: PrescriptionSubmissionPayload, drugs: any[], prescriptionId?: string): Promise<any> => {
    
    let presCode = prescriptionId;
    let method = prescriptionId ? 'PUT' : 'POST';
    let endpoint = prescriptionId ? `${QA_API_BASE_URL}/care-patients/${prescriptionId}` : `${QA_API_BASE_URL}/care-patients`;
    
    const presResponse = await fetch(endpoint, {
        method: method,
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(prescriptionPayload),
    });

    if (!presResponse.ok) {
        const errorData = await presResponse.json().catch(() => ({ message: 'Failed to save prescription.' }));
        throw new Error(errorData.message || `Request failed with status ${presResponse.status}`);
    }
    
    const presData = await presResponse.json();
    if (!presCode) {
        presCode = presData?.prescription?.prescription_id;
        if (!presCode) {
            throw new Error("Failed to get new prescription ID from the response.");
        }
    }

    if (drugs && drugs.length > 0) {
      const drugPromises = drugs.map(drug => {
          // Step 2: Save Content
          const contentPayload = {
              pres_code: presCode!,
              cover_id: drug.coverId,
              content: drug.content
          };
          const contentPromise = savePrescriptionContent(contentPayload);

          // Step 3: Save Answers
          const answerPayload = {
              pres_id: presCode!,
              cover_id: drug.coverId,
              name: prescriptionPayload.Pres_Name,
              drug_name: drug.correctDrugName,
              drug_type: drug.dosageForm,
              drug_qty: String(drug.quantity),
              morning_qty: drug.morningQty,
              afternoon_qty: drug.afternoonQty,
              evening_qty: drug.eveningQty,
              night_qty: drug.nightQty,
              meal_type: drug.meal_type,
              using_type: drug.usingFrequency,
              at_a_time: drug.at_a_time,
              hour_qty: drug.hour_qty,
              additional_description: drug.additionalInstruction,
              created_by: prescriptionPayload.created_by
          };
          const answerPromise = saveOrUpdateDispensingAnswer(answerPayload);
          
          return Promise.all([contentPromise, answerPromise]);
      });

      const results = await Promise.allSettled(drugPromises);
      
      const failedSaves = results.filter(r => r.status === 'rejected');
      if (failedSaves.length > 0) {
          console.error('Some drug contents or answers failed to save:', failedSaves);
          throw new Error(`${failedSaves.length} drug(s) failed to save properly.`);
      }
    }


    return presData;
};

export const updatePrescriptionContent = async (payload: { pres_code: string; cover_id: string; content: string }): Promise<PrescriptionDetail> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-content/${payload.pres_code}/${payload.cover_id}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: payload.content }),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update prescription content.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }

    return response.json();
};

// --- MediMind API Functions ---

export async function getMediMindItems(): Promise<MediMindItem[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-medicines/`);
    if (!response.ok) {
        throw new Error('Failed to fetch MediMind items');
    }
    return response.json();
}

export async function getMediMindItemById(id: string | number): Promise<MediMindItem> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-medicines/${id}/`);
    if (!response.ok) {
        throw new Error('Failed to fetch medicine details');
    }
    return response.json();
}

export async function createMediMindItem(formData: FormData): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-medicines/`, {
        method: 'POST',
        body: formData,
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create item' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function updateMediMindItem(id: string, formData: FormData): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-medicines/${id}/`, {
        method: 'POST', // Note: API uses POST for updates with FormData
        body: formData,
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update item' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function deleteMediMindItem(id: string): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-medicines/${id}/`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete item' }));
        throw new Error(errorData.message || 'API Error');
    }
}

// MediMind Levels
export async function getMediMindLevels(): Promise<MediMindLevel[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-levels/`);
    if (!response.ok) {
        throw new Error('Failed to fetch levels');
    }
    return response.json();
}

export async function getMediMindLevelById(id: string): Promise<MediMindLevel> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-levels/${id}/`);
    if (!response.ok) {
        throw new Error('Failed to fetch level');
    }
    const data = await response.json();
    return Array.isArray(data) ? data[0] : data;
}

export async function createMediMindLevel(data: { level_name: string; created_by: string }): Promise<MediMindLevel> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-levels/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create level' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function updateMediMindLevel(id: string, data: { level_name: string }): Promise<MediMindLevel> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-levels/${id}/`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update level' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function deleteMediMindLevel(id: string): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-levels/${id}/`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete level' }));
        throw new Error(errorData.message || 'API Error');
    }
}

// MediMind Questions
export async function getMediMindQuestions(): Promise<MediMindQuestion[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-questions/`);
    if (!response.ok) {
        throw new Error('Failed to fetch MediMind questions');
    }
    return response.json();
}

export async function createMediMindQuestion(data: { question: string; created_by: string }): Promise<MediMindQuestion> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-questions/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create question' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function updateMediMindQuestion(id: string, data: { question: string }): Promise<MediMindQuestion> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-questions/${id}/`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update question' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function deleteMediMindQuestion(id: string): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-questions/${id}/`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete question' }));
        throw new Error(errorData.message || 'API Error');
    }
}

// MediMind Answer Options
export async function getMediMindAnswers(): Promise<MediMindAnswer[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-quest-answers`);
    if (!response.ok) {
        throw new Error('Failed to fetch answer options');
    }
    return response.json();
}

export async function createMediMindAnswer(data: { question_id: number; answer: string; created_by: string }): Promise<MediMindAnswer> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-quest-answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create answer option' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function updateMediMindAnswer(id: string, data: { question_id: number; answer: string }): Promise<MediMindAnswer> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-quest-answers/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update answer option' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function deleteMediMindAnswer(id: string): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-quest-answers/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete answer option' }));
        throw new Error(errorData.message || 'API Error');
    }
}

// MediMind Level Questions
export async function getMediMindLevelQuestions(): Promise<MediMindLevelQuestion[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-level-questions`);
    if (!response.ok) {
        throw new Error('Failed to fetch level-question mappings');
    }
    return response.json();
}

export async function getMediMindLevelQuestionsByLevel(levelId: string | number): Promise<MediMindLevelQuestion[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-level-questions/level/${levelId}/`);
    if (!response.ok) {
        throw new Error('Failed to fetch level-specific question mappings');
    }
    return response.json();
}

export async function addMediMindLevelQuestion(data: { level_id: number; question_id: number; created_by: string }): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-level-questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to assign question to level' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function removeMediMindLevelQuestion(id: string): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-level-questions/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to remove question from level' }));
        throw new Error(errorData.message || 'API Error');
    }
}

// MediMind Medicine-Specific Answers
export async function getMediMindMedicineAnswers(): Promise<MediMindMedicineAnswer[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-answers/`);
    if (!response.ok) {
        throw new Error('Failed to fetch medicine-specific answers');
    }
    return response.json();
}

export async function saveMediMindMedicineAnswer(data: { medicine_id: number; question_id: number; answer_id: number; created_by: string }): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-answers/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to save medicine answer' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function deleteMediMindMedicineAnswer(id: string): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-answers/${id}/`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to remove medicine answer' }));
        throw new Error(errorData.message || 'API Error');
    }
}

// MediMind Level-Medicine Mappings
export async function getMediMindLevelMedicines(): Promise<MediMindLevelMedicine[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-level-medicines/`);
    if (!response.ok) {
        throw new Error('Failed to fetch level-medicine mappings');
    }
    return response.json();
}

export async function getMediMindLevelMedicinesByLevel(levelId: string | number): Promise<MediMindLevelMedicine[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-level-medicines/level/${levelId}/`);
    if (!response.ok) {
        throw new Error('Failed to fetch level-specific medicine mappings');
    }
    return response.json();
}

export async function addMediMindLevelMedicine(data: { level_id: number; medicine_id: number; created_by: string }): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-level-medicines/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to add medicine to level' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function removeMediMindLevelMedicine(id: string): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-level-medicines/${id}/`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to remove medicine from level' }));
        throw new Error(errorData.message || 'API Error');
    }
}

// MediMind Student Side
export async function submitMediMindStudentAnswer(data: { level_id: number; medicine_id: number; question_id: number; answer_id: number; correct_status: string; created_by: string | number }): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-student-answers/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to submit answer' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function getMediMindStudentAnswers(): Promise<MediMindStudentAnswer[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-student-answers/`);
    if (!response.ok) {
        throw new Error('Failed to fetch student answers');
    }
    return response.json();
}

export async function getMediMindStudentAnswersByStudent(studentId: string | number): Promise<MediMindStudentAnswer[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-student-answers/student/${studentId}/`);
    if (!response.ok) {
        throw new Error('Failed to fetch student answer history');
    }
    return response.json();
}

export async function deleteMediMindStudentAnswer(id: string | number): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-student-answers/${id}/`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete student answer' }));
        throw new Error(errorData.message || 'API Error');
    }
}

export async function getMediMindStudentStats(studentId: string | number): Promise<MediMindStudentStats> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-student-answers/stats/${studentId}/`);
    if (!response.ok) {
        throw new Error('Failed to fetch student statistics');
    }
    return response.json();
}

// --- WinPharma API Functions ---

export async function getWinPharmaLevelsByCourse(courseCode: string): Promise<WinPharmaLevel[]> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level/course/${courseCode}`);
    if (!response.ok) {
        throw new Error('Failed to fetch WinPharma levels');
    }
    return response.json();
}

export async function getWinPharmaLevels(): Promise<WinPharmaLevel[]> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level/`);
    if (!response.ok) {
        throw new Error('Failed to fetch WinPharma levels');
    }
    return response.json();
}


export async function getWinPharmaLevelById(id: string): Promise<WinPharmaLevel> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level/${id}/`);
    if (!response.ok) {
        throw new Error('Failed to fetch level');
    }
    const data = await response.json();
    return Array.isArray(data) ? data[0] : data;
}

export async function createWinPharmaLevel(data: { 
    course_code: string; 
    level_name: string; 
    is_active: number; 
    created_at: string; 
    created_by: string; 
}): Promise<WinPharmaLevel> {

    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create level' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function updateWinPharmaLevel(id: string, data: { 
    level_name: string; 
    is_active?: number; 
    course_code?: string;
    created_at?: string;
    created_by?: string;
}): Promise<WinPharmaLevel> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });



    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update level' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function deleteWinPharmaLevel(id: string): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level/${id}/`, {
        method: 'DELETE',
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete level' }));
        throw new Error(errorData.message || 'API Error');
    }
}

// WinPharma Resources (Tasks)
export async function getWinPharmaTasks(levelId?: string): Promise<WinPharmaTask[]> {
    const url = levelId ? `${QA_API_BASE_URL}/win_pharma_level_resources/level/${levelId}/` : `${QA_API_BASE_URL}/win_pharma_level_resources/`;
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error('Failed to fetch WinPharma resources');
    }
    return response.json();
}

export async function createWinPharmaTask(formData: FormData): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level_resources/`, {
        method: 'POST',
        body: formData,
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create task' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function updateWinPharmaTask(id: string, formData: FormData): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level_resources/${id}/`, {
        // Use POST for multipart updates; PHP doesn't reliably parse PUT multipart into $_POST/$_FILES.
        method: 'POST',
        body: formData,
    });


    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update task' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function deleteWinPharmaTask(id: string): Promise<void> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level_resources/${id}/`, {
        method: 'DELETE',
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete task' }));
        throw new Error(errorData.message || 'API Error');
    }
}

// --- WinPharma Submission APIs ---

export async function createWinPharmaSubmission(formData: FormData): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_submission/`, {
        method: 'POST',
        body: formData,
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create submission' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function getWinPharmaSubmissionResults(userName: string, batchCode: string): Promise<WinPharmaSubmissionResults> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_submission/get-results?UserName=${userName}&batchCode=${batchCode}`);
    if (!response.ok) {
        throw new Error('Failed to fetch submission results');
    }
    return response.json();
}

export async function getWinPharmaSubmissions(userName: string, batchCode: string): Promise<WinPharmaSubmission[]> {
    const url = `${QA_API_BASE_URL}/win_pharma_submission/get-submissions-by-filter?UserName=${userName}&batchCode=${batchCode}`;
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error('Failed to fetch submissions');
    }
    return response.json();
}

/** Grading needs staffHeaders(), so the server knows who graded. A student sends none. */
export async function updateWinPharmaSubmission(id: string | number, formData: FormData, headers?: Record<string, string>): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_submission/${id}/`, {
        method: 'POST',
        headers,
        body: formData,
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update submission' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function getWinPharmaSubmissionLevelCount(userName: string, batchCode: string): Promise<{ count: number }> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_submission/get-submission-level-count?UserName=${userName}&batchCode=${batchCode}`);
    if (!response.ok) {
        throw new Error('Failed to fetch level count');
    }
    return response.json();
}

export async function getWinPharmaLevelsOfficial(courseCode: string): Promise<WinPharmaLevel[]> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_level/course/${courseCode}`);
    if (!response.ok) {
        throw new Error('Failed to fetch winpharma levels');
    }
    const data = await response.json();
    return Array.isArray(data) ? data : (data.data || data.levels || []);
}
export async function getAllWinPharmaSubmissionsAdmin(courseCode?: string): Promise<WinPharmaSubmission[]> {
    const url = courseCode 
        ? `${QA_API_BASE_URL}/win_pharma_submission/?courseCode=${courseCode}` 
        : `${QA_API_BASE_URL}/win_pharma_submission/`;
        
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error('Failed to fetch all WinPharma submissions');
    }
    return response.json();
}

export async function getWinPharmaSubmission(id: string | number): Promise<WinPharmaSubmission> {
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_submission/${id}`);
    if (!response.ok) {
        throw new Error('Failed to fetch WinPharma submission');
    }
    return response.json();
}

export async function getWinpharmaCommonReasons(): Promise<{ id: string; reason: string }[]> {
    const response = await fetch(`${QA_API_BASE_URL}/winpharma_common_resons/`);
    if (!response.ok) {
        throw new Error('Failed to fetch common reasons');
    }
    return response.json();
}

export async function getWinPharmaCommonReason(id: string | number): Promise<{ reason: string }> {
    const response = await fetch(`${QA_API_BASE_URL}/winpharma_common_resons/${id}`);
    if (!response.ok) {
        throw new Error('Failed to fetch common reason');
    }
    return response.json();
}

export async function createWinpharmaCommonReason(data: any): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/winpharma_common_resons/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create common reason' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function updateWinpharmaCommonReason(id: string | number, data: any): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/winpharma_common_resons/${id}/`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update common reason' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function deleteWinpharmaCommonReason(id: string | number): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/winpharma_common_resons/${id}/`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete common reason' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

/** from and to are the days of grading (yyyy-MM-dd, both included). Leave one empty for no limit. */
export async function getWinPharmaGraderPerformance(courseCode: string, from = '', to = ''): Promise<any> {
    const query = new URLSearchParams({ courseCode });
    if (from) query.set('from', from);
    if (to) query.set('to', to);
    const response = await fetch(`${QA_API_BASE_URL}/win_pharma_submission/performance/?${query}`);
    if (!response.ok) {
        throw new Error('Failed to fetch grader performance data');
    }
    return response.json();
}

// MediMind Course-Level Assignments
export async function getMediMindCourseLevels(): Promise<any[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-course-levels/`);
    if (!response.ok) {
        throw new Error('Failed to fetch MediMind course-level assignments');
    }
    return response.json();
}

export async function getMediMindLevelsByCourse(courseCode: string): Promise<MediMindLevel[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-course-levels/course/${courseCode}/`);
    if (!response.ok) {
        throw new Error('Failed to fetch levels for course');
    }
    return response.json();
}

export async function getMediMindStudentLevels(courseCodes: string[]): Promise<MediMindLevel[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-course-levels/student-levels/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ course_codes: courseCodes }),
    });
    if (!response.ok) {
        throw new Error('Failed to fetch student-specific levels');
    }
    return response.json();
}

export async function assignMediMindLevelToCourse(data: { course_code: string; level_id: number; assigned_by: string }): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-course-levels/assign/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to assign level' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function unassignMediMindLevelFromCourse(data: { course_code: string; level_id: number }): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-course-levels/unassign/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to unassign level' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function getMediMindBatchReport(courseCode: string): Promise<any[]> {
    const response = await fetch(`${QA_API_BASE_URL}/medi-mind-course-levels/report/${courseCode}/`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch report' }));
        throw new Error(errorData.message || 'API Error');
    }
    return response.json();
}

export async function getDpadActivePrescriptions(): Promise<any[]> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/get-active-prescriptions/`);
    if (!response.ok) {
        throw new Error('Failed to fetch active prescriptions');
    }
    return response.json();
}

export async function getDpadSubmittedAnswers(loggedUser: string): Promise<any[]> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/get-submitted-answers/?loggedUser=${loggedUser}`);
    if (!response.ok) {
        throw new Error('Failed to fetch submitted answers');
    }
    return response.json();
}

export async function getDpadPrescriptionCovers(prescriptionId: string): Promise<string[]> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/get-prescription-covers/?prescriptionId=${prescriptionId}`);
    if (!response.ok) {
        throw new Error('Failed to fetch prescription covers');
    }
    return response.json();
}

export async function getDpadPrescriptionDetails(prescriptionId: string): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/prescription-details/?prescriptionId=${prescriptionId}`);
    if (!response.ok) {
        throw new Error('Failed to fetch prescription details');
    }
    return response.json();
}

export async function submitDpadAnswer(loggedUser: string, data: any): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/submit-answer/?loggedUser=${loggedUser}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        throw new Error('Failed to submit dispensing label');
    }
    return response.json();
}

export async function getDpadOverallGrade(loggedUser: string, courseCode?: string | null): Promise<any> {
    let url = `${QA_API_BASE_URL}/d-pad/get-overall-grade/?loggedUser=${loggedUser}`;
    if (courseCode) {
        url += `&courseCode=${encodeURIComponent(courseCode)}`;
    }
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error('Failed to fetch overall grade');
    }
    return response.json();
}

export async function getDpadAllPrescriptions(): Promise<any[]> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/admin/get-all-prescriptions/`);
    if (!response.ok) {
        throw new Error('Failed to fetch all prescriptions');
    }
    return response.json();
}

export async function updateDpadPrescriptionStatus(prescriptionId: string, status: string): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/admin/update-status/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prescriptionId, status }),
    });
    if (!response.ok) {
        throw new Error('Failed to update status');
    }
    return response.json();
}

export async function saveDpadPrescription(data: any): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/admin/save-prescription/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        throw new Error('Failed to save prescription');
    }
    return response.json();
}

export async function saveDpadAnswerKey(loggedUser: string, data: any): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/admin/save-answer-key/?loggedUser=${loggedUser}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        throw new Error('Failed to save answer key');
    }
    return response.json();
}

export async function getDpadAnswerKey(prescriptionId: string, coverId: string): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/admin/get-answer-key/?prescriptionId=${prescriptionId}&coverId=${coverId}`);
    if (response.status === 404) {
        return null;
    }
    if (!response.ok) {
        throw new Error('Failed to fetch answer key');
    }
    return response.json();
}

/** Admin: get active prescriptions assigned to a specific course */
export async function getDpadActivePrescriptionsByCourse(courseCode: string): Promise<any[]> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/get-active-by-course/?courseCode=${courseCode}`);
    if (!response.ok) throw new Error('Failed to fetch prescriptions for course');
    return response.json();
}

/** Admin: assign a prescription to a course */
export async function assignDpadPrescriptionToCourse(
    prescriptionId: string,
    courseCode: string,
    assignedBy?: string
): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/admin/assign-to-course/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prescription_id: prescriptionId, course_code: courseCode, assigned_by: assignedBy }),
    });
    if (!response.ok) throw new Error('Failed to assign prescription to course');
    return response.json();
}

/** Admin: remove a prescription from a course */
export async function unassignDpadPrescriptionFromCourse(
    prescriptionId: string,
    courseCode: string
): Promise<any> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/admin/unassign-from-course/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prescription_id: prescriptionId, course_code: courseCode }),
    });
    if (!response.ok) throw new Error('Failed to unassign prescription from course');
    return response.json();
}

/** Admin: get all course_codes currently assigned to a prescription */
export async function getDpadPrescriptionCourses(prescriptionId: string): Promise<string[]> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/admin/prescription-courses/?prescriptionId=${prescriptionId}`);
    if (!response.ok) throw new Error('Failed to fetch prescription courses');
    return response.json();
}

/** Admin: get all course assignments for all prescriptions (bulk) */
export async function getDpadAllCourseAssignments(): Promise<any[]> {
    const response = await fetch(`${QA_API_BASE_URL}/d-pad/admin/all-course-assignments/`);
    if (!response.ok) throw new Error('Failed to fetch all course assignments');
    return response.json();
}

/** Care Saved Answers (Dropdown Options) CRUD */

export const getCareSavedAnswers = async (): Promise<CareSavedAnswer[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-saved-answers`);
    if (!response.ok) {
        throw new Error('Failed to fetch care saved answers');
    }
    return response.json();
};

export const createCareSavedAnswer = async (data: Partial<CareSavedAnswer>): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-saved-answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to create care saved answer');
    return response.json();
};

export const updateCareSavedAnswer = async (id: string, data: Partial<CareSavedAnswer>): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-saved-answers/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update care saved answer');
    return response.json();
};

export const deleteCareSavedAnswer = async (id: string): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/care-saved-answers/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete care saved answer');
    return response.json();
};
