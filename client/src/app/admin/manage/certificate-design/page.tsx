// Unified Studio Designer Page (Certificate & Transcript Vector Studio)
"use client";

import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Save, Move, Image as ImageIcon, Eye, Plus, Trash2, AlignLeft, AlignCenter, AlignRight, Type, Check, ExternalLink, FileText, Award, Edit3, Maximize2, Bold, Italic } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { getParentCourses } from '@/lib/actions/courses';
import { getCertificateTemplate, saveCertificateTemplate } from '@/lib/actions/certificates';
import { getTranscriptTemplate, saveTranscriptTemplate } from '@/lib/actions/transcripts';
import { FONT_LIST, getFontFamilyStyle, formatInlineText } from '@/components/print/CertificateLayout';

// Type definitions for drag-and-drop template elements
export interface DocumentElement {
    id: string;
    type: 'title' | 'paragraph' | 'course_name' | 'student_name' | 'sentence' | 'qr_code' | 'info_block' | 'company_br' | 'image' | 'grading_scale' | 'divider' | 'student_grade';
    content: string;
    x: number; // percentage (0 - 100)
    y: number; // percentage (0 - 100)
    fontSize: number; // in pixels (scaled down in preview)
    fontWeight: 'normal' | 'semibold' | 'bold' | 'black';
    color: string;
    align: 'left' | 'center' | 'right';
    width?: number;
    lineHeight?: number;
    fontFamily?: string;
    imageUrl?: string;
    strokeWidth?: number;
}

// Helpers to convert percentage coordinates (0-100%) to/from Physical Centimeters (cm)
const getPageDimensionsCm = (pageSize: string, orientation: string) => {
    const isPortrait = orientation === 'Portrait';
    if (pageSize === 'Letter') {
        return isPortrait ? { width: 21.59, height: 27.94 } : { width: 27.94, height: 21.59 };
    }
    // A4 Default
    return isPortrait ? { width: 21.0, height: 29.7 } : { width: 29.7, height: 21.0 };
};

const xToLeftCm = (x: number, docWidthCm: number) => {
    return Number(((x / 100) * docWidthCm).toFixed(2));
};

const leftCmToX = (leftCm: number, docWidthCm: number) => {
    if (docWidthCm <= 0) return 0;
    return Math.min(100, Math.max(0, Number(((leftCm / docWidthCm) * 100).toFixed(2))));
};

const yToTopCm = (y: number, docHeightCm: number) => {
    return Number(((y / 100) * docHeightCm).toFixed(2));
};

const topCmToY = (topCm: number, docHeightCm: number) => {
    if (docHeightCm <= 0) return 0;
    return Math.min(100, Math.max(0, Number(((topCm / docHeightCm) * 100).toFixed(2))));
};

const DEFAULT_BACKGROUNDS = [
    { name: "Pharma Course Standard", url: "https://content-provider.pharmacollege.lk/certificates/certificate-bg-standard.png" },
    { name: "English Course Standard", url: "https://content-provider.pharmacollege.lk/certificates/certificate-bg-english-free-v1.png" },
    { name: "Workshop General", url: "https://content-provider.pharmacollege.lk/certificates/certificate-bg-workshop.png" }
];

export function UnifiedDocumentStudioPage({ initialDocType = 'Certificate' }: { initialDocType?: 'Certificate' | 'Transcript' }) {
    const queryClient = useQueryClient();
    
    const [docType, setDocType] = useState<'Certificate' | 'Transcript'>(initialDocType);
    const [selectedCourseCode, setSelectedCourseCode] = useState<string>('');
    const [templateName, setTemplateName] = useState<string>('');
    const [isActive, setIsActive] = useState<boolean>(true);
    const [backImage, setBackImage] = useState<string>('');
    const [orientation, setOrientation] = useState<'Landscape' | 'Portrait'>('Landscape');
    const [pageSize, setPageSize] = useState<'A4' | 'Letter'>('A4');
    const [isTextModalOpen, setIsTextModalOpen] = useState(false);
    const [elements, setElements] = useState<DocumentElement[]>([]);
    const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
    const [selectedElementIds, setSelectedElementIds] = useState<string[]>([]);
    const [zoom, setZoom] = useState<number>(1.0);

    // Bounding container ref for calculating drag positions
    const canvasRef = useRef<HTMLDivElement>(null);
    const draggingRef = useRef<{
        elementId: string;
        startX: number;
        startY: number;
        initialX: number;
        initialY: number;
    } | null>(null);

    // Fetch courses
    const { data: courses, isLoading: isLoadingCourses } = useQuery({
        queryKey: ['parentCourses'],
        queryFn: getParentCourses,
    });

    // Fetch template for selected course & docType strictly from certificate_template table
    const { data: templateResponse, isLoading: isLoadingTemplate } = useQuery({
        queryKey: ['certificateTemplate', selectedCourseCode, docType],
        queryFn: () => getCertificateTemplate(selectedCourseCode, docType),
        enabled: !!selectedCourseCode,
    });

    const handleCourseChange = (courseCode: string) => {
        setSelectedCourseCode(courseCode);
    };

    const saveCertMutation = useMutation({
        mutationFn: saveCertificateTemplate,
        onSuccess: (data) => {
            if (data.success) {
                toast({ title: 'Success', description: `${docType} template saved successfully!` });
                queryClient.invalidateQueries({ queryKey: ['certificateTemplate', selectedCourseCode] });
            } else {
                toast({ variant: 'destructive', title: 'Error', description: data.error || 'Failed to save certificate template.' });
            }
        },
        onError: (err: any) => {
            toast({ variant: 'destructive', title: 'Error', description: err.message || 'An error occurred while saving.' });
        }
    });

    const saveTransMutation = useMutation({
        mutationFn: (data: { courseId: string, templateData: any }) => saveTranscriptTemplate(data.courseId, data.templateData),
        onSuccess: (data) => {
            if (data.success || data.message) {
                toast({ title: 'Success', description: 'Transcript template saved successfully!' });
                queryClient.invalidateQueries({ queryKey: ['transcriptTemplate', selectedCourseCode] });
            } else {
                toast({ variant: 'destructive', title: 'Error', description: data.error || 'Failed to save transcript template.' });
            }
        },
        onError: (err: any) => {
            toast({ variant: 'destructive', title: 'Error', description: err.message || 'An error occurred while saving.' });
        }
    });

    // Populate editor when course template is loaded
    useEffect(() => {
        if (templateResponse?.success && templateResponse.template) {
            const t = templateResponse.template;
            
            // Parse JSON from template_json or template_data
            let parsed: any = {};
            const rawJson = t.template_json || t.template_data;
            if (rawJson) {
                try {
                    parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
                } catch (e) {
                    parsed = {};
                }
            }
            
            if (docType === 'Certificate') {
                setTemplateName(t.template_name || `Certificate for ${selectedCourseCode}`);
                setIsActive(Number(t.is_active) === 1);
                setBackImage(t.back_image || DEFAULT_BACKGROUNDS[0].url);
                setOrientation((t.orientation as 'Landscape' | 'Portrait') || 'Landscape');
                
                if (parsed.elements && Array.isArray(parsed.elements) && parsed.elements.length > 0) {
                    const hasTranscriptElements = parsed.elements.some((el: any) => 
                        (el.content && el.content.includes('ACADEMIC TRANSCRIPT')) || 
                        (el.content && el.content.includes('{{MODULE_LIST}}'))
                    );
                    if (hasTranscriptElements) {
                        loadDefaultElements('Certificate');
                    } else {
                        setElements(parsed.elements);
                        setPageSize(parsed.pageSize || 'A4');
                    }
                } else {
                    loadLegacyElements(t);
                }
            } else {
                // Transcript loading
                setTemplateName(parsed.template_name || t.template_name || `Transcript for ${selectedCourseCode}`);
                setIsActive(parsed.isActive !== undefined ? parsed.isActive : (t.is_active !== undefined ? Number(t.is_active) === 1 : true));
                setBackImage(parsed.backImage || t.back_image || DEFAULT_BACKGROUNDS[0].url);
                setOrientation((parsed.orientation as 'Landscape' | 'Portrait') || (t.orientation as 'Landscape' | 'Portrait') || 'Portrait');
                setPageSize((parsed.pageSize as 'A4' | 'Letter') || 'A4');

                if (parsed.elements && Array.isArray(parsed.elements) && parsed.elements.length > 0) {
                    setElements(parsed.elements);
                } else {
                    loadDefaultElements('Transcript');
                }
            }
            setSelectedElementId(null);
        } else {
            // Default template initialization
            setTemplateName(`${docType} for ${selectedCourseCode || 'Course'}`);
            setIsActive(true);
            setBackImage(DEFAULT_BACKGROUNDS[0].url);
            setPageSize('A4');
            loadDefaultElements(docType);
            setSelectedElementId(null);
        }
    }, [templateResponse, selectedCourseCode, docType]);

    // Keydown listeners for arrow key navigation (nudging), delete element, and duplicate (Ctrl+D)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!selectedElementId) return;
            
            const activeEl = document.activeElement;
            if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.getAttribute('contenteditable') === 'true')) {
                return;
            }

            const step = e.shiftKey ? 5 : 1;

            if (e.key === 'ArrowUp') {
                e.preventDefault();
                setElements(prev => prev.map(item => 
                    item.id === selectedElementId ? { ...item, y: Math.max(0, item.y - step) } : item
                ));
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setElements(prev => prev.map(item => 
                    item.id === selectedElementId ? { ...item, y: Math.min(100, item.y + step) } : item
                ));
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setElements(prev => prev.map(item => 
                    item.id === selectedElementId ? { ...item, x: Math.max(0, item.x - step) } : item
                ));
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                setElements(prev => prev.map(item => 
                    item.id === selectedElementId ? { ...item, x: Math.min(100, item.x + step) } : item
                ));
            } else if ((e.key === 'd' || e.key === 'D') && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                handleDuplicateElement(selectedElementId);
            } else if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                removeElement(selectedElementId);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedElementId]);

    const loadDefaultElements = (type: 'Certificate' | 'Transcript') => {
        if (type === 'Transcript') {
            setElements([
                { id: '1', type: 'title', content: 'ACADEMIC TRANSCRIPT', x: 50, y: 7, fontSize: 22, fontWeight: 'bold', color: '#000000', align: 'center', fontFamily: 'Inter' },
                { id: '2', type: 'course_name', content: '{{COURSE_NAME}}', x: 50, y: 12, fontSize: 16, fontWeight: 'bold', color: '#000000', align: 'center', fontFamily: 'Inter' },
                { id: 'd1', type: 'divider', content: '', x: 50, y: 16, width: 90, strokeWidth: 1, color: '#000000', fontSize: 12, fontWeight: 'normal', align: 'center' },
                { id: '3', type: 'paragraph', content: 'This is to certify that {{STUDENT_NAME}} has successfully completed the Certificate Course in Pharmaceuticals conducted by Ceylon Pharma College.', x: 50, y: 22, fontSize: 12, fontWeight: 'normal', color: '#1E293B', align: 'center', width: 90, fontFamily: 'Inter' },
                { id: '4', type: 'sentence', content: '{{MODULE_LIST}}', x: 50, y: 40, fontSize: 11, fontWeight: 'normal', color: '#0F172A', align: 'left', width: 90, fontFamily: 'Inter' },
                { id: '5', type: 'info_block', content: 'Candidate Name: {{STUDENT_NAME}}\nDuration: {{DURATION}}\nCompleted Date: {{COMPLETED_DATE}}\nStudent Number: {{STUDENT_ID}}\nCertificate Number: {{CERTIFICATE_ID}}', x: 24, y: 66, fontSize: 11, fontWeight: 'normal', color: '#000000', align: 'left', fontFamily: 'Inter' },
                { id: '6', type: 'student_grade', content: 'Final Grade : {{GRADE}}', x: 16, y: 80, fontSize: 18, fontWeight: 'bold', color: '#000000', align: 'left', fontFamily: 'Inter' },
                { id: '7', type: 'image', content: 'https://content-provider.pharmacollege.lk/certificates/sample-signature.png', x: 80, y: 66, fontSize: 16, fontWeight: 'normal', color: '#000000', align: 'center', width: 22 },
                { id: '8', type: 'company_br', content: 'Dilip Fonseka,\nCourse Director', x: 80, y: 74, fontSize: 11, fontWeight: 'bold', color: '#000000', align: 'center', fontFamily: 'Inter' },
                { id: '9', type: 'qr_code', content: '{{QR_CODE}}', x: 85, y: 84, fontSize: 14, fontWeight: 'normal', color: '#000000', align: 'right', fontFamily: 'Inter' },
                { id: 'd2', type: 'divider', content: '', x: 50, y: 89, width: 90, strokeWidth: 1, color: '#000000', fontSize: 12, fontWeight: 'normal', align: 'center' },
                { id: 'gs1', type: 'grading_scale', content: "Percentage | Grade | Classification\n85–100 | A+ | Distinction\n75–84 | A | Excellent\n65–74 | B | Very Good\n55–64 | C | Good\n50–54 | D | Pass\nBelow 50 | F | Fail", x: 24, y: 94, fontSize: 10, fontWeight: 'normal', color: '#000000', align: 'left', width: 45, fontFamily: 'Inter' },
                { id: '10', type: 'sentence', content: '{{TRANSCRIPT_REF_ID}}', x: 74, y: 97, fontSize: 8, fontWeight: 'normal', color: '#64748B', align: 'right', fontFamily: 'Inter' },
            ]);
            setOrientation('Portrait');
        } else {
            setElements([
                { id: '1', type: 'title', content: 'CERTIFICATE OF COMPLETION', x: 50, y: 18, fontSize: 24, fontWeight: 'bold', color: '#0F172A', align: 'center', fontFamily: 'Inter' },
                { id: '2', type: 'paragraph', content: 'This is to certify that', x: 50, y: 26, fontSize: 14, fontWeight: 'normal', color: '#475569', align: 'center', fontFamily: 'Inter' },
                { id: '3', type: 'student_name', content: '{{STUDENT_NAME}}', x: 50, y: 38, fontSize: 32, fontWeight: 'bold', color: '#1E293B', align: 'center', fontFamily: 'Inter' },
                { id: '4', type: 'sentence', content: 'has successfully completed the prescribed course of study in', x: 50, y: 48, fontSize: 13, fontWeight: 'normal', color: '#475569', align: 'center', fontFamily: 'Inter' },
                { id: '5', type: 'course_name', content: '{{COURSE_NAME}}', x: 50, y: 56, fontSize: 20, fontWeight: 'semibold', color: '#0F172A', align: 'center', fontFamily: 'Inter' },
                { id: '6', type: 'info_block', content: 'Certificate ID: {{CERTIFICATE_ID}}\nIssued Date: {{ISSUED_DATE}}\nStudent Number: {{STUDENT_ID}}', x: 22, y: 84, fontSize: 11, fontWeight: 'normal', color: '#64748B', align: 'left', fontFamily: 'Inter' },
                { id: '7', type: 'company_br', content: 'Ceylon Pharma College (Pvt) Ltd', x: 82, y: 84, fontSize: 11, fontWeight: 'semibold', color: '#64748B', align: 'right', fontFamily: 'Inter' },
                { id: '8', type: 'qr_code', content: '{{QR_CODE}}', x: 8, y: 82, fontSize: 14, fontWeight: 'normal', color: '#000000', align: 'left', fontFamily: 'Inter' },
            ]);
            setOrientation('Landscape');
        }
    };

    const loadLegacyElements = (t: any) => {
        const top_name = t.top_to_name ? (t.top_to_name / 800) * 100 : 38;
        const top_date = t.top_to_date ? (t.top_to_date / 800) * 100 : 84;
        const left_date = t.left_to_date ? t.left_to_date : 22;
        const top_qr = t.top_to_qr ? (t.top_to_qr / 800) * 100 : 82;
        const left_qr = t.left_to_qr ? t.left_to_qr : 8;

        setElements([
            { id: '1', type: 'title', content: 'CERTIFICATE OF COMPLETION', x: 50, y: 18, fontSize: 24, fontWeight: 'bold', color: '#0F172A', align: 'center', fontFamily: 'Inter' },
            { id: '2', type: 'paragraph', content: 'This is to certify that', x: 50, y: 26, fontSize: 14, fontWeight: 'normal', color: '#475569', align: 'center', fontFamily: 'Inter' },
            { id: '3', type: 'student_name', content: '{{STUDENT_NAME}}', x: 50, y: top_name, fontSize: 32, fontWeight: 'bold', color: '#1E293B', align: 'center', fontFamily: 'Inter' },
            { id: '4', type: 'sentence', content: 'has successfully completed the prescribed course of study in', x: 50, y: 48, fontSize: 13, fontWeight: 'normal', color: '#475569', align: 'center', fontFamily: 'Inter' },
            { id: '5', type: 'course_name', content: '{{COURSE_NAME}}', x: 50, y: 56, fontSize: 20, fontWeight: 'semibold', color: '#0F172A', align: 'center', fontFamily: 'Inter' },
            { id: '6', type: 'info_block', content: 'Certificate ID: {{CERTIFICATE_ID}}\nIssued Date: {{ISSUED_DATE}}\nStudent Number: {{STUDENT_ID}}', x: left_date, y: top_date, fontSize: 11, fontWeight: 'normal', color: '#64748B', align: 'left', fontFamily: 'Inter' },
            { id: '7', type: 'company_br', content: 'Ceylon Pharma College (Pvt) Ltd', x: 82, y: top_date, fontSize: 11, fontWeight: 'semibold', color: '#64748B', align: 'right', fontFamily: 'Inter' },
            { id: '8', type: 'qr_code', content: '{{QR_CODE}}', x: left_qr, y: top_qr, fontSize: t.qr_width || 14, fontWeight: 'normal', color: '#000000', align: 'left', fontFamily: 'Inter' },
        ]);
    };

    const addElement = (type: DocumentElement['type']) => {
        const id = Date.now().toString();
        let newEl: DocumentElement = {
            id,
            type,
            content: 'New Text',
            x: 50,
            y: 50,
            fontSize: 16,
            fontWeight: 'normal',
            color: '#1E293B',
            align: 'center',
            fontFamily: 'Inter',
            width: 90
        };

        if (type === 'title') {
            newEl.content = docType === 'Transcript' ? 'ACADEMIC RECORD' : 'CERTIFICATE OF ACHIEVEMENT';
            newEl.fontSize = 22;
            newEl.fontWeight = 'bold';
        } else if (type === 'student_name') {
            newEl.content = '{{STUDENT_NAME}}';
            newEl.fontSize = docType === 'Transcript' ? 20 : 30;
            newEl.fontWeight = 'bold';
        } else if (type === 'course_name') {
            newEl.content = '{{COURSE_NAME}}';
            newEl.fontSize = docType === 'Transcript' ? 16 : 20;
            newEl.fontWeight = 'semibold';
        } else if (type === 'sentence') {
            newEl.content = docType === 'Transcript' ? '{{RESULTS_TABLE}}' : 'has fulfilled all statutory and academic requirements.';
            newEl.fontSize = 11;
            newEl.align = 'center';
            newEl.width = 90;
        } else if (type === 'info_block') {
            newEl.content = docType === 'Transcript' ? 'Student ID: {{STUDENT_ID}}  |  Batch: {{BATCH}}' : 'Certificate ID: {{CERTIFICATE_ID}}\nIssued Date: {{ISSUED_DATE}}';
            newEl.fontSize = 11;
        } else if (type === 'company_br') {
            newEl.content = 'Ceylon Pharma College (Pvt) Ltd';
            newEl.fontSize = 10;
        } else if (type === 'qr_code') {
            newEl.content = '{{QR_CODE}}';
            newEl.fontSize = 14;
            newEl.align = 'left';
        } else if (type === 'image') {
            newEl.content = 'https://content-provider.pharmacollege.lk/certificates/sample-signature.png';
            newEl.width = 25;
        } else if (type === 'grading_scale') {
            newEl.content = "Percentage | Grade | Classification\n85–100 | A+ | Distinction\n75–84 | A | Excellent\n65–74 | B | Very Good\n55–64 | C | Good\n50–54 | D | Pass\nBelow 50 | F | Fail";
            newEl.fontSize = 10;
            newEl.fontWeight = 'normal';
            newEl.align = 'left';
            newEl.width = 45;
            newEl.color = '#000000';
        } else if (type === 'divider') {
            newEl.content = '';
            newEl.width = 90;
            newEl.strokeWidth = 1;
            newEl.color = '#000000';
        } else if (type === 'student_grade') {
            newEl.content = 'Final Grade : {{GRADE}}';
            newEl.fontSize = 18;
            newEl.fontWeight = 'bold';
            newEl.align = 'left';
            newEl.width = 40;
            newEl.color = '#000000';
        }

        setElements(prev => [...prev, newEl]);
        setSelectedElementId(id);
        setSelectedElementIds([id]);
    };

    const removeElement = (id: string) => {
        setElements(prev => prev.filter(el => el.id !== id));
        if (selectedElementId === id) setSelectedElementId(null);
        setSelectedElementIds(prev => prev.filter(item => item !== id));
    };

    const handleDuplicateElement = (id: string) => {
        const target = elements.find(el => el.id === id);
        if (!target) return;
        const newId = Date.now().toString();
        const duplicated: DocumentElement = {
            ...target,
            id: newId,
            x: Math.min(95, target.x + 3),
            y: Math.min(95, target.y + 3)
        };
        setElements(prev => [...prev, duplicated]);
        setSelectedElementId(newId);
        setSelectedElementIds([newId]);
        toast({ title: 'Duplicated', description: 'Element duplicated successfully.' });
    };

    const updateSelectedElement = (fields: Partial<DocumentElement>) => {
        if (!selectedElementId) return;
        setElements(prev => prev.map(el => {
            if (el.id === selectedElementId) {
                return { ...el, ...fields };
            }
            return el;
        }));
    };

    const handleBulkAlign = (action: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'distribute-h' | 'distribute-v' | 'canvas-center-x' | 'canvas-center-y') => {
        if (selectedElementIds.length === 0) return;
        const selectedEls = elements.filter(el => selectedElementIds.includes(el.id));
        if (selectedEls.length === 0) return;

        if (action === 'left') {
            const minX = Math.min(...selectedEls.map(el => el.x));
            setElements(prev => prev.map(el => selectedElementIds.includes(el.id) ? { ...el, x: minX } : el));
        } else if (action === 'center') {
            const avgX = Math.round(selectedEls.reduce((acc, el) => acc + el.x, 0) / selectedEls.length);
            setElements(prev => prev.map(el => selectedElementIds.includes(el.id) ? { ...el, x: avgX } : el));
        } else if (action === 'right') {
            const maxX = Math.max(...selectedEls.map(el => el.x));
            setElements(prev => prev.map(el => selectedElementIds.includes(el.id) ? { ...el, x: maxX } : el));
        } else if (action === 'top') {
            const minY = Math.min(...selectedEls.map(el => el.y));
            setElements(prev => prev.map(el => selectedElementIds.includes(el.id) ? { ...el, y: minY } : el));
        } else if (action === 'middle') {
            const avgY = Math.round(selectedEls.reduce((acc, el) => acc + el.y, 0) / selectedEls.length);
            setElements(prev => prev.map(el => selectedElementIds.includes(el.id) ? { ...el, y: avgY } : el));
        } else if (action === 'bottom') {
            const maxY = Math.max(...selectedEls.map(el => el.y));
            setElements(prev => prev.map(el => selectedElementIds.includes(el.id) ? { ...el, y: maxY } : el));
        } else if (action === 'distribute-v' && selectedEls.length > 2) {
            const sorted = [...selectedEls].sort((a, b) => a.y - b.y);
            const minY = sorted[0].y;
            const maxY = sorted[sorted.length - 1].y;
            const gap = (maxY - minY) / (sorted.length - 1);
            const yMap = new Map<string, number>();
            sorted.forEach((el, idx) => {
                yMap.set(el.id, Math.round(minY + idx * gap));
            });
            setElements(prev => prev.map(el => yMap.has(el.id) ? { ...el, y: yMap.get(el.id)! } : el));
        } else if (action === 'canvas-center-x') {
            setElements(prev => prev.map(el => selectedElementIds.includes(el.id) ? { ...el, x: 50 } : el));
        } else if (action === 'canvas-center-y') {
            setElements(prev => prev.map(el => selectedElementIds.includes(el.id) ? { ...el, y: 50 } : el));
        }
    };

    const handleBulkTextAlign = (align: 'left' | 'center' | 'right') => {
        if (selectedElementIds.length === 0) return;
        setElements(prev => prev.map(el => selectedElementIds.includes(el.id) ? { ...el, align } : el));
    };

    const handleBulkStyleMatch = () => {
        if (!selectedElementId || selectedElementIds.length < 2) return;
        const refEl = elements.find(el => el.id === selectedElementId);
        if (!refEl) return;
        setElements(prev => prev.map(el => {
            if (selectedElementIds.includes(el.id) && el.id !== selectedElementId) {
                return {
                    ...el,
                    fontSize: refEl.fontSize,
                    fontWeight: refEl.fontWeight,
                    color: refEl.color,
                    fontFamily: refEl.fontFamily,
                    align: refEl.align
                };
            }
            return el;
        }));
        toast({ title: 'Styles Matched', description: `Applied style properties from ${refEl.type} to selected elements.` });
    };

    // Dragging handlers
    const handleElementMouseDown = (e: React.MouseEvent, el: DocumentElement) => {
        e.stopPropagation();
        setSelectedElementId(el.id);
        if (!e.shiftKey && !selectedElementIds.includes(el.id)) {
            setSelectedElementIds([el.id]);
        } else if (e.shiftKey && !selectedElementIds.includes(el.id)) {
            setSelectedElementIds(prev => [...prev, el.id]);
        }

        draggingRef.current = {
            elementId: el.id,
            startX: e.clientX,
            startY: e.clientY,
            initialX: el.x,
            initialY: el.y
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    };

    const handleMouseMove = (e: MouseEvent) => {
        if (!draggingRef.current || !canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();
        
        const deltaXPixels = e.clientX - draggingRef.current.startX;
        const deltaYPixels = e.clientY - draggingRef.current.startY;

        const deltaXPercent = (deltaXPixels / rect.width) * 100;
        const deltaYPercent = (deltaYPixels / rect.height) * 100;

        let newX = Math.round(draggingRef.current.initialX + deltaXPercent);
        let newY = Math.round(draggingRef.current.initialY + deltaYPercent);

        // Constrain bounds to canvas (0 - 100)
        newX = Math.max(0, Math.min(100, newX));
        newY = Math.max(0, Math.min(100, newY));

        const targetId = draggingRef.current.elementId;

        setElements(prev => prev.map(item => {
            if (item.id === targetId) {
                return { ...item, x: newX, y: newY };
            }
            return item;
        }));
    };

    const handleMouseUp = () => {
        draggingRef.current = null;
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
    };

    // Edge resize drag for Wrap Width
    const handleResizeMouseDown = (e: React.MouseEvent, el: DocumentElement) => {
        e.stopPropagation();
        e.preventDefault();
        const startX = e.clientX;
        const initialWidth = el.width || 90;
        
        const handleResizeMouseMove = (moveEvent: MouseEvent) => {
            if (!canvasRef.current) return;
            const rect = canvasRef.current.getBoundingClientRect();
            const deltaX = moveEvent.clientX - startX;
            const deltaPercent = (deltaX / rect.width) * 100 * 2;
            const newWidth = Math.max(10, Math.min(100, Math.round(initialWidth + deltaPercent)));
            
            setElements(prev => prev.map(item => 
                item.id === el.id ? { ...item, width: newWidth } : item
            ));
        };

        const handleResizeMouseUp = () => {
            window.removeEventListener('mousemove', handleResizeMouseMove);
            window.removeEventListener('mouseup', handleResizeMouseUp);
        };

        window.addEventListener('mousemove', handleResizeMouseMove);
        window.addEventListener('mouseup', handleResizeMouseUp);
    };

    const handleBgSelect = (url: string) => {
        setBackImage(url);
    };

    const handleSave = () => {
        if (!selectedCourseCode) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select a course workspace first.' });
            return;
        }

        const nameEl = elements.find(el => el.type === 'student_name');
        const dateEl = elements.find(el => el.type === 'info_block');
        const qrEl = elements.find(el => el.type === 'qr_code');

        const top_to_name = nameEl ? Math.round((nameEl.y / 100) * 800) : 304;
        const left_to_date = dateEl ? Math.round(dateEl.x) : 22;
        const top_to_date = dateEl ? Math.round((dateEl.y / 100) * 800) : 672;

        const left_to_qr = qrEl ? Math.round(qrEl.x) : 8;
        const top_to_qr = qrEl ? Math.round((qrEl.y / 100) * 800) : 656;
        const qr_width = qrEl ? Math.round(qrEl.fontSize) : 14;

        const courseObj = courses?.find((c: any) => c.course_code === selectedCourseCode || String(c.id) === String(selectedCourseCode));
        const courseId = courseObj ? String(courseObj.id) : selectedCourseCode;

        const payload = {
            course_code: selectedCourseCode,
            docType: docType,
            template_name: templateName || `${docType} for ${selectedCourseCode}`,
            left_margin: 0,
            top_to_name,
            left_to_date,
            top_to_date,
            left_to_qr,
            top_to_qr,
            qr_width,
            is_active: isActive ? 1 : 0,
            back_image: backImage,
            orientation: orientation,
            template_json: JSON.stringify({
                docType,
                pageSize,
                orientation,
                elements
            })
        };
        saveCertMutation.mutate(payload);
    };

    const selectedElement = elements.find(el => el.id === selectedElementId);
    const selectedCourseObj = courses?.find((c: any) => c.course_code === selectedCourseCode || String(c.id) === String(selectedCourseCode));
    const selectedCourseName = selectedCourseObj ? selectedCourseObj.course_name : 'Diploma in Pharmacy Practice';
    const docDimensions = getPageDimensionsCm(pageSize, orientation);

    if (!selectedCourseCode) {
        return (
            <div className="p-4 md:p-8 space-y-6 pb-20 bg-background text-foreground min-h-[80vh] flex flex-col justify-center items-center border border-border rounded-2xl shadow-2xl">
                {/* Dynamic Google Fonts Link */}
                <link href="https://fonts.googleapis.com/css2?family=Alex+Brush&family=Carlito:ital,wght@0,400;0,700;1,400;1,700&family=Caveat:wght@400..700&family=Cinzel:wght@400..900&family=Great+Vibes&family=Inter:wght@300..900&family=Lora:ital,wght@0,400..700;1,400..700&family=Montserrat:wght@300..900&family=Playfair+Display:ital,wght@0,400..900;1,400..900&display=swap" rel="stylesheet" />
                <div className="max-w-md w-full space-y-6 text-center">
                    <header className="space-y-2">
                        <div className="text-4xl justify-center flex mb-2">{docType === 'Certificate' ? '🎨' : '📜'}</div>
                        <h1 className="text-3xl font-headline font-bold text-foreground tracking-tight">
                            Document Studio Designer
                        </h1>
                        <p className="text-muted-foreground text-sm">Choose a course workspace to begin designing vector layout templates.</p>
                    </header>
                    <Card className="border-border bg-card shadow-xl text-foreground">
                        <CardHeader className="text-left pb-3">
                            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Select Project Workspace</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-1.5">
                                <Label className="text-xs text-muted-foreground">Document Type</Label>
                                <Select value={docType} onValueChange={(val: any) => setDocType(val)}>
                                    <SelectTrigger className="w-full bg-background border-border text-foreground font-semibold h-10">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-card border-border text-foreground">
                                        <SelectItem value="Certificate" className="cursor-pointer">🎨 Certificate Template</SelectItem>
                                        <SelectItem value="Transcript" className="cursor-pointer">📜 Academic Transcript Template</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs text-muted-foreground">Course Workspace</Label>
                                {isLoadingCourses ? (
                                    <div className="flex items-center justify-center gap-2 py-4 text-muted-foreground text-sm">
                                        <Loader2 className="animate-spin h-5 w-5 text-primary"/> Loading project courses...
                                    </div>
                                ) : (
                                    <Select value={selectedCourseCode} onValueChange={handleCourseChange}>
                                        <SelectTrigger className="w-full bg-background border-border text-foreground focus:ring-primary h-10">
                                            <SelectValue placeholder="Select a course..." />
                                        </SelectTrigger>
                                        <SelectContent className="bg-card border-border text-foreground">
                                            {courses?.map((course: any) => (
                                                <SelectItem key={course.id} value={course.course_code} className="hover:bg-muted focus:bg-muted cursor-pointer">
                                                    {course.course_name} ({course.course_code})
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        );
    }

    const savePending = saveCertMutation.isPending || saveTransMutation.isPending;

    return (
        <div className="flex flex-col w-full h-[calc(100vh-136px)] md:h-[calc(100vh-72px)] min-h-[600px] bg-background text-foreground border border-border rounded-2xl rounded-b-none overflow-hidden shadow-2xl font-sans -mb-4 md:-mb-8">
            {/* Dynamic Google Fonts Link */}
            <link href="https://fonts.googleapis.com/css2?family=Alex+Brush&family=Carlito:ital,wght@0,400;0,700;1,400;1,700&family=Caveat:wght@400..700&family=Cinzel:wght@400..900&family=Great+Vibes&family=Inter:wght@300..900&family=Lora:ital,wght@0,400..700;1,400..700&family=Montserrat:wght@300..900&family=Playfair+Display:ital,wght@0,400..900;1,400..900&display=swap" rel="stylesheet" />

            {/* Photoshop/Word Top Action Bar */}
            <div className="h-14 bg-card border-b border-border flex items-center justify-between px-4 gap-4 flex-shrink-0">
                {/* Brand & Project Selector */}
                <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-foreground tracking-wider flex items-center gap-1.5 mr-1">
                        <span className="text-primary">{docType === 'Certificate' ? '🎨' : '📜'}</span> Studio
                    </span>

                    {/* Document Type Switcher (Certificate vs Transcript) */}
                    <Select value={docType} onValueChange={(val: any) => setDocType(val)}>
                        <SelectTrigger className="w-36 h-8 bg-background border-border text-xs text-foreground font-semibold">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-card border-border text-foreground text-xs">
                            <SelectItem value="Certificate" className="cursor-pointer">🎨 Certificate</SelectItem>
                            <SelectItem value="Transcript" className="cursor-pointer">📜 Transcript</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select value={selectedCourseCode} onValueChange={handleCourseChange}>
                        <SelectTrigger className="w-56 h-8 bg-background border-border text-xs text-foreground font-medium">
                            <SelectValue placeholder="Select course..." />
                        </SelectTrigger>
                        <SelectContent className="bg-card border-border text-foreground text-xs">
                            {courses?.map((course: any) => (
                                <SelectItem key={course.id} value={course.course_code} className="hover:bg-muted focus:bg-muted cursor-pointer">
                                    {course.course_name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {/* Quick Selection Typography Settings */}
                {selectedElement && selectedElement.type !== 'qr_code' ? (
                    <div className="hidden lg:flex items-center gap-3.5 border-l border-border pl-4 flex-1 justify-start">
                        {/* Font Family */}
                        <div className="flex items-center gap-1.5">
                            <Select 
                                value={selectedElement.fontFamily || 'Inter'} 
                                onValueChange={(val: any) => updateSelectedElement({ fontFamily: val })}
                            >
                                <SelectTrigger className="w-36 h-8 bg-background border-border text-xs text-foreground font-mono">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-card border-border text-foreground max-h-[320px]">
                                    {FONT_LIST.map((font) => (
                                        <SelectItem key={font.value} value={font.value} className="cursor-pointer py-1.5 hover:bg-muted focus:bg-muted">
                                            <span style={{ fontFamily: font.family, fontSize: '13px' }}>{font.label}</span>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        
                        <div className="flex items-center border border-border rounded bg-background h-8 px-1">
                            <span className="text-[10px] text-muted-foreground px-1 font-mono">Size</span>
                            <input 
                                type="number"
                                value={selectedElement.fontSize}
                                onChange={(e) => updateSelectedElement({ fontSize: Math.max(5, parseInt(e.target.value) || 12) })}
                                className="w-10 bg-transparent text-xs text-foreground border-none focus:outline-none text-center font-mono font-semibold"
                            />
                            <span className="text-[10px] text-muted-foreground pr-1">px</span>
                        </div>
                        
                        <div className="flex border border-border rounded overflow-hidden bg-background h-8">
                            <Button 
                                variant={selectedElement.align === 'left' ? "default" : "ghost"}
                                size="icon" 
                                className="h-full w-8 rounded-none border-none text-muted-foreground hover:text-foreground"
                                onClick={() => updateSelectedElement({ align: 'left' })}
                                title="Align Text Left"
                            >
                                <AlignLeft className="h-3.5 w-3.5"/>
                            </Button>
                            <Button 
                                variant={selectedElement.align === 'center' ? "default" : "ghost"}
                                size="icon" 
                                className="h-full w-8 rounded-none border-none text-muted-foreground hover:text-foreground"
                                onClick={() => updateSelectedElement({ align: 'center' })}
                                title="Align Text Center"
                            >
                                <AlignCenter className="h-3.5 w-3.5"/>
                            </Button>
                            <Button 
                                variant={selectedElement.align === 'right' ? "default" : "ghost"}
                                size="icon" 
                                className="h-full w-8 rounded-none border-none text-muted-foreground hover:text-foreground"
                                onClick={() => updateSelectedElement({ align: 'right' })}
                                title="Align Text Right"
                            >
                                <AlignRight className="h-3.5 w-3.5"/>
                            </Button>
                        </div>

                        <Select 
                            value={selectedElement.fontWeight} 
                            onValueChange={(val: any) => updateSelectedElement({ fontWeight: val })}
                        >
                            <SelectTrigger className="w-24 h-8 bg-background border-border text-xs text-foreground">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-card border-border text-foreground">
                                <SelectItem value="normal">Normal</SelectItem>
                                <SelectItem value="semibold">Semibold</SelectItem>
                                <SelectItem value="bold">Bold</SelectItem>
                                <SelectItem value="black">Black</SelectItem>
                            </SelectContent>
                        </Select>
                        
                        <Select 
                            value={String(selectedElement.lineHeight || 1.3)} 
                            onValueChange={(val: string) => updateSelectedElement({ lineHeight: parseFloat(val) })}
                        >
                            <SelectTrigger className="w-24 h-8 bg-background border-border text-xs text-foreground" title="Line Spacing / Height">
                                <span className="text-[10px] text-muted-foreground mr-1">Line:</span>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-card border-border text-foreground">
                                <SelectItem value="0.9">0.9 Tight</SelectItem>
                                <SelectItem value="1.0">1.0 Single</SelectItem>
                                <SelectItem value="1.2">1.2 Normal</SelectItem>
                                <SelectItem value="1.3">1.3 Default</SelectItem>
                                <SelectItem value="1.5">1.5 Relaxed</SelectItem>
                                <SelectItem value="1.8">1.8 Wide</SelectItem>
                                <SelectItem value="2.0">2.0 Double</SelectItem>
                            </SelectContent>
                        </Select>

                        <div className="flex items-center gap-1.5 bg-background border border-border h-8 px-2 rounded">
                            <input 
                                type="color" 
                                value={selectedElement.color}
                                onChange={(e) => updateSelectedElement({ color: e.target.value })}
                                className="w-4 h-4 p-0 cursor-pointer bg-transparent border-none"
                            />
                            <span className="text-[10px] font-mono text-foreground">{selectedElement.color.toUpperCase()}</span>
                        </div>
                    </div>
                ) : (
                    <div className="hidden lg:flex items-center text-xs text-muted-foreground font-sans italic flex-1 justify-start">
                        Select a canvas element to edit typography, alignments, and widths in real-time.
                    </div>
                )}

                <div className="flex gap-2 items-center">
                    <div className="flex items-center gap-1.5 bg-background border border-border rounded-md px-1.5 h-8 mr-1">
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-6 w-6 text-muted-foreground hover:text-foreground border-none"
                            onClick={() => setZoom(prev => Math.max(0.5, Math.round((prev - 0.1) * 10) / 10))}
                            disabled={zoom <= 0.5}
                            title="Zoom Out"
                        >
                            -
                        </Button>
                        <span className="text-[11px] font-mono font-bold text-foreground min-w-[32px] text-center">
                            {Math.round(zoom * 100)}%
                        </span>
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-6 w-6 text-muted-foreground hover:text-foreground border-none"
                            onClick={() => setZoom(prev => Math.min(2.0, Math.round((prev + 0.1) * 10) / 10))}
                            disabled={zoom >= 2.0}
                            title="Zoom In"
                        >
                            +
                        </Button>
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            className="text-[9px] text-muted-foreground hover:text-foreground py-0.5 px-1 h-auto font-sans font-medium"
                            onClick={() => setZoom(1.0)}
                        >
                            Reset
                        </Button>
                    </div>

                    <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => window.open(`/print/certificate/preview?course_code=${encodeURIComponent(selectedCourseCode)}&doc_type=${docType}`, '_blank')}
                        className="h-8 text-xs border-border hover:bg-muted text-foreground"
                    >
                        <ExternalLink className="h-3.5 w-3.5 mr-1.5"/> Preview print
                    </Button>
                    <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => loadDefaultElements(docType)}
                        className="h-8 text-xs border-border hover:bg-muted text-foreground"
                        title="Reset canvas layout to default"
                    >
                        Reset Layout
                    </Button>
                    <Button 
                        onClick={handleSave} 
                        disabled={savePending} 
                        size="sm"
                        className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
                    >
                        {savePending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin"/> : <Save className="mr-1.5 h-3.5 w-3.5"/>}
                        Save Template
                    </Button>
                </div>
            </div>

            <div className="flex flex-1 overflow-hidden h-[calc(100%-56px)]">
                <div className="w-72 bg-background border-r border-border flex flex-col h-full flex-shrink-0 overflow-y-auto p-4 space-y-5">
                    <div className="space-y-2">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Canvas Library Elements</Label>
                        <div className="grid grid-cols-2 gap-1.5">
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('title')}>
                                <Plus className="h-3 w-3 mr-1"/> Title
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('student_name')}>
                                <Plus className="h-3 w-3 mr-1"/> Student Name
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('course_name')}>
                                <Plus className="h-3 w-3 mr-1"/> Course Name
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('sentence')}>
                                <Plus className="h-3 w-3 mr-1"/> {docType === 'Transcript' ? 'Module List' : 'Sentence'}
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('info_block')}>
                                <Plus className="h-3 w-3 mr-1"/> Info Block
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('image')}>
                                <Plus className="h-3 w-3 mr-1"/> Signature Image
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('qr_code')}>
                                <Plus className="h-3 w-3 mr-1"/> QR Code
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('company_br')}>
                                <Plus className="h-3 w-3 mr-1"/> Company BR
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('grading_scale')}>
                                <Plus className="h-3 w-3 mr-1"/> Grading Scale
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('divider')}>
                                <Plus className="h-3 w-3 mr-1"/> Horizontal Line
                            </Button>
                            <Button size="sm" variant="outline" className="text-[11px] h-7 bg-card border-border hover:bg-muted text-foreground" onClick={() => addElement('student_grade')}>
                                <Plus className="h-3 w-3 mr-1"/> Student Grade
                            </Button>
                        </div>
                    </div>

                    <div className="space-y-2 border-t border-border pt-4">
                        <div className="flex justify-between items-center">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Placed Layers</Label>
                            <span className="text-[9px] font-mono bg-muted px-1 py-0.5 rounded text-muted-foreground">
                                {elements.length} Total
                            </span>
                        </div>
                        <div className="max-h-48 overflow-y-auto space-y-1 bg-background border border-border rounded p-1.5">
                            {elements.map(el => {
                                const isSelected = selectedElementId === el.id;
                                const isMultiSelected = selectedElementIds.includes(el.id);
                                return (
                                    <div 
                                        key={el.id}
                                        className={`flex justify-between items-center px-2 py-1 rounded text-xs cursor-pointer border transition-colors ${
                                            isSelected 
                                                ? 'bg-primary/20 border-primary text-foreground font-semibold' 
                                                : isMultiSelected
                                                    ? 'bg-yellow-500/10 border-yellow-500/50 text-yellow-400'
                                                    : 'hover:bg-muted border-transparent text-muted-foreground hover:text-foreground'
                                        }`}
                                        onClick={(e) => {
                                            if (e.shiftKey) {
                                                setSelectedElementIds(prev => 
                                                    prev.includes(el.id) ? prev.filter(id => id !== el.id) : [...prev, el.id]
                                                );
                                            } else {
                                                setSelectedElementId(el.id);
                                                setSelectedElementIds(prev => prev.includes(el.id) ? prev : [el.id]);
                                            }
                                        }}
                                    >
                                        <div className="flex items-center gap-2 truncate flex-1">
                                            <input 
                                                type="checkbox" 
                                                checked={isMultiSelected}
                                                onChange={(e) => {
                                                    e.stopPropagation();
                                                    setSelectedElementIds(prev => 
                                                        prev.includes(el.id) ? prev.filter(id => id !== el.id) : [...prev, el.id]
                                                    );
                                                }}
                                                className="h-3 w-3 accent-primary cursor-pointer rounded"
                                            />
                                            <span className="capitalize truncate font-mono text-[10px] flex items-center">
                                                <Type className="h-3 w-3 mr-1 text-muted-foreground"/> {el.type.replace('_', ' ')}
                                            </span>
                                        </div>
                                        <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-5 w-5 text-muted-foreground hover:text-destructive hover:bg-destructive/10" 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                removeElement(el.id);
                                            }}
                                        >
                                            <Trash2 className="h-3 w-3"/>
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="space-y-4 border-t border-border pt-4 flex-1">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Page Configurations</Label>
                        
                        <div className="space-y-1.5">
                            <Label htmlFor="templateName" className="text-xs text-muted-foreground">Template Title</Label>
                            <Input 
                                id="templateName" 
                                value={templateName} 
                                onChange={(e) => setTemplateName(e.target.value)}
                                className="h-8 bg-card border-border text-xs text-foreground focus:ring-1 focus:ring-primary"
                                placeholder="Template Title..."
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label htmlFor="pageSize" className="text-[10px] text-muted-foreground">Paper Sizing</Label>
                                <Select value={pageSize} onValueChange={(val: any) => setPageSize(val)}>
                                    <SelectTrigger id="pageSize" className="h-7 bg-card border-border text-[11px] text-foreground">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-card border-border text-foreground">
                                        <SelectItem value="A4">A4 Sheet</SelectItem>
                                        <SelectItem value="Letter">Letter Size</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="orientation" className="text-[10px] text-muted-foreground">Orientation</Label>
                                <Select value={orientation} onValueChange={(val: any) => setOrientation(val)}>
                                    <SelectTrigger id="orientation" className="h-7 bg-card border-border text-[11px] text-foreground">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-card border-border text-foreground">
                                        <SelectItem value="Landscape">Landscape</SelectItem>
                                        <SelectItem value="Portrait">Portrait</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="backImage" className="text-xs text-muted-foreground font-sans">Background Asset</Label>
                            <Input 
                                id="backImage" 
                                value={backImage} 
                                onChange={(e) => setBackImage(e.target.value)}
                                className="h-8 bg-card border-border text-xs text-foreground font-mono"
                                placeholder="Background image URL..."
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-[10px] text-muted-foreground">Preset Backgrounds</Label>
                            <div className="flex flex-col gap-1.5">
                                {DEFAULT_BACKGROUNDS.map((bg) => (
                                    <button
                                        key={bg.name}
                                        onClick={() => handleBgSelect(bg.url)}
                                        className={`px-2 py-1 text-left rounded text-[10px] truncate border transition-colors ${
                                            backImage === bg.url 
                                                ? 'bg-primary/20 border-primary text-foreground font-semibold' 
                                                : 'bg-card hover:bg-muted border-border text-muted-foreground'
                                        }`}
                                    >
                                        {bg.name}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-border pt-3 mt-3">
                            <Label htmlFor="isActive" className="text-xs text-muted-foreground font-medium">Activate Layout</Label>
                            <Switch 
                                id="isActive"
                                checked={isActive}
                                onCheckedChange={setIsActive}
                            />
                        </div>
                    </div>
                </div>

                <div className="flex-1 bg-muted overflow-hidden flex flex-col items-center justify-start relative p-4 select-none">
                    <div className="w-full h-full overflow-auto flex justify-center items-center p-8 py-20">
                        {isLoadingTemplate ? (
                            <div className="flex flex-col items-center justify-center p-12 text-muted-foreground">
                                <Loader2 className="h-8 w-8 animate-spin text-primary mb-2"/>
                                <p className="text-sm">Loading {docType} Canvas...</p>
                            </div>
                        ) : (
                            <div className="flex-shrink-0 transition-transform duration-100 ease-out py-6 px-8 flex flex-col items-start" style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}>
                                {/* Top Horizontal Ruler (X-Axis in Centimeters) */}
                                <div 
                                    className={`h-5 bg-card border border-border rounded-t border-b-0 relative flex items-end select-none overflow-hidden font-mono text-[9px] text-muted-foreground mb-0 ml-6 ${
                                        orientation === 'Landscape' ? 'w-[800px]' : 'w-[560px]'
                                    }`}
                                >
                                    {Array.from({ length: Math.ceil(docDimensions.width) + 1 }).map((_, cm) => {
                                        const pct = (cm / docDimensions.width) * 100;
                                        if (pct > 100) return null;
                                        const isMajor = cm % 2 === 0;
                                        return (
                                            <div key={cm} className="absolute bottom-0 flex flex-col items-center transform -translate-x-1/2" style={{ left: `${pct}%` }}>
                                                {isMajor && <span className="text-[8px] text-muted-foreground -mt-1 leading-none mb-0.5">{cm}</span>}
                                                <div className={`bg-gray-500 ${isMajor ? 'h-2.5 w-[1px]' : 'h-1.5 w-[1px] opacity-50'}`} />
                                            </div>
                                        );
                                    })}
                                    {/* Active Marker on X Ruler */}
                                    {selectedElement && (
                                        <div 
                                            className="absolute top-0 bottom-0 w-[2px] bg-emerald-400 z-30 pointer-events-none transition-all duration-75"
                                            style={{ left: `${selectedElement.x}%` }}
                                            title={`Left: ${xToLeftCm(selectedElement.x, docDimensions.width)} cm`}
                                        />
                                    )}
                                </div>

                                {/* Canvas + Left Vertical Ruler Container */}
                                <div className="flex items-start">
                                    {/* Left Vertical Ruler (Y-Axis in Centimeters) */}
                                    <div 
                                        className={`w-6 bg-card border border-border rounded-l border-r-0 relative select-none overflow-hidden font-mono text-[9px] text-muted-foreground flex-shrink-0 ${
                                            orientation === 'Landscape' ? 'h-[565.65px]' : 'h-[792px]'
                                        }`}
                                    >
                                        {Array.from({ length: Math.ceil(docDimensions.height) + 1 }).map((_, cm) => {
                                            const pct = (cm / docDimensions.height) * 100;
                                            if (pct > 100) return null;
                                            const isMajor = cm % 2 === 0;
                                            return (
                                                <div key={cm} className="absolute right-0 flex items-center transform -translate-y-1/2" style={{ top: `${pct}%` }}>
                                                    {isMajor && <span className="text-[8px] text-muted-foreground mr-1 leading-none">{cm}</span>}
                                                    <div className={`bg-gray-500 ${isMajor ? 'w-2.5 h-[1px]' : 'w-1.5 h-[1px] opacity-50'}`} />
                                                </div>
                                            );
                                        })}
                                        {/* Active Marker on Y Ruler */}
                                        {selectedElement && (
                                            <div 
                                                className="absolute left-0 right-0 h-[2px] bg-emerald-400 z-30 pointer-events-none transition-all duration-75"
                                                style={{ top: `${selectedElement.y}%` }}
                                                title={`Top: ${yToTopCm(selectedElement.y, docDimensions.height)} cm`}
                                            />
                                        )}
                                    </div>

                                    {/* Canvas Document */}
                                    <div 
                                        ref={canvasRef}
                                        className={`relative border border-border bg-white text-black shadow-xl select-none overflow-hidden ${
                                            orientation === 'Landscape' 
                                                ? 'w-[800px] aspect-[297/210]' 
                                                : 'w-[560px] aspect-[210/297]'
                                        }`}
                                        style={{
                                            backgroundImage: backImage ? `url('${backImage}')` : 'none',
                                            backgroundSize: 'cover',
                                            backgroundPosition: 'center',
                                            backgroundRepeat: 'no-repeat',
                                            backgroundColor: '#fafafa'
                                        }}
                                    >
                                        <div className="absolute inset-0 bg-[linear-gradient(to_right,#e5e7eb_1px,transparent_1px),linear-gradient(to_bottom,#e5e7eb_1px,transparent_1px)] bg-[size:3%_3%] opacity-25 pointer-events-none"/>

                                        {elements.map(el => {
                                            const isSelected = selectedElementId === el.id;
                                            const isMultiSelected = selectedElementIds.includes(el.id);
                                            
                                            let displayText = el.content;
                                            if (displayText) {
                                                displayText = displayText
                                                    .replace(/{{STUDENT_NAME}}/g, 'H.Rodriguez')
                                                    .replace(/\[Student Name\]/g, 'H.Rodriguez')
                                                    .replace(/{{COURSE_NAME}}/g, selectedCourseName)
                                                    .replace(/\[Course Name\]/g, selectedCourseName)
                                                    .replace(/{{TRANSCRIPT_REF_ID}}/g, 'TRNS/253555/260815/CPCC29/CREF4623')
                                                    .replace(/{{TRANSCRIPT_ID}}/g, 'TRNS/253555/260815/CPCC29/CREF4623')
                                                    .replace(/\[Transcript ID\]/g, 'TRNS/253555/260815/CPCC29/CREF4623')
                                                    .replace(/{{CERTIFICATE_ID}}/g, 'CREF4623')
                                                    .replace(/\[Certificate ID\]/g, 'CREF4623')
                                                    .replace(/{{STUDENT_ID}}/g, 'PA30172')
                                                    .replace(/\[Student ID\]/g, 'PA30172')
                                                    .replace(/{{NIC}}/g, '200486202343')
                                                    .replace(/\[NIC\]/g, '200486202343')
                                                    .replace(/{{ISSUED_DATE}}/g, 'March 29, 2026')
                                                    .replace(/\[Issued Date\]/g, 'March 29, 2026')
                                                    .replace(/{{COMPLETED_DATE}}/g, 'March 29, 2026')
                                                    .replace(/{{DATE_CODE}}/g, '260815')
                                                    .replace(/{{DURATION}}/g, '6 Months')
                                                    .replace(/{{GRADE}}/g, 'B')
                                                    .replace(/{{BATCH}}/g, 'CPCC29')
                                                    .replace(/\[Batch\]/g, 'CPCC29')
                                                    .replace(/{{PV_NUMBER}}/g, '253555');
                                            }

                                            if (el.type === 'image') {
                                                return (
                                                    <div
                                                        key={el.id}
                                                        className={`absolute cursor-move transform -translate-x-1/2 -translate-y-1/2 transition-[outline] duration-150 flex items-center justify-center bg-transparent border-none ${
                                                            isSelected 
                                                                ? 'outline-1 outline outline-dashed outline-primary outline-offset-1 z-30' 
                                                                : isMultiSelected
                                                                    ? 'outline-1 outline outline-dashed outline-yellow-500 outline-offset-1 z-20'
                                                                    : 'outline-none'
                                                        }`}
                                                        style={{
                                                            left: `${el.x}%`,
                                                            top: `${el.y}%`,
                                                            width: `${el.width || 22}%`,
                                                        }}
                                                        onMouseDown={(e) => handleElementMouseDown(e, el)}
                                                    >
                                                        {el.content ? (
                                                            <img 
                                                                src={el.content} 
                                                                alt="Signature / Image" 
                                                                className="w-full h-auto object-contain max-h-32 pointer-events-none border-none bg-transparent outline-none shadow-none" 
                                                            />
                                                        ) : (
                                                            <div className="w-full h-12 bg-transparent border border-dashed border-gray-400 flex items-center justify-center text-[10px] text-gray-500 font-mono">
                                                                Signature / Image
                                                            </div>
                                                        )}
                                                        {isSelected && (
                                                            <>
                                                                <div 
                                                                    className="absolute -top-7 left-0 bg-card border border-border text-foreground rounded shadow-lg flex items-center divide-x divide-border z-50 overflow-hidden h-6 select-none" 
                                                                    onMouseDown={e => e.stopPropagation()}
                                                                >
                                                                    <div className="flex items-center px-1.5 gap-1 text-[8px] font-mono text-muted-foreground">
                                                                        <Move className="h-2 w-2"/> Move
                                                                    </div>
                                                                    <button 
                                                                        type="button"
                                                                        onClick={() => handleDuplicateElement(el.id)}
                                                                        className="px-1.5 py-0.5 text-[8px] hover:bg-muted flex items-center gap-1 transition-colors text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 border-l border-border"
                                                                        title="Duplicate Element (Ctrl+D)"
                                                                    >
                                                                        Copy
                                                                    </button>
                                                                    <button 
                                                                        type="button"
                                                                        onClick={() => removeElement(el.id)}
                                                                        className="px-1.5 py-0.5 text-[8px] hover:bg-red-500/20 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 flex items-center gap-1 transition-colors border-l border-border"
                                                                        title="Delete Element"
                                                                    >
                                                                        Delete
                                                                    </button>
                                                                </div>
                                                                <div 
                                                                    className="absolute right-0 top-0 bottom-0 w-2.5 cursor-col-resize bg-primary/20 hover:bg-primary/50 border-r border-primary flex items-center justify-center rounded-r z-40"
                                                                    onMouseDown={(e) => handleResizeMouseDown(e, el)}
                                                                    title="Drag right edge to change width"
                                                                >
                                                                    <div className="h-3.5 w-[1px] bg-primary" />
                                                                </div>
                                                            </>
                                                        )}
                                                    </div>
                                                );
                                            }

                                            if (el.type === 'qr_code') {
                                                return (
                                                    <div
                                                        key={el.id}
                                                        className={`absolute cursor-move transform -translate-x-1/2 -translate-y-1/2 transition-[outline] duration-150 p-1 flex items-center justify-center bg-white/70 border rounded ${
                                                            isSelected 
                                                                ? 'outline-2 outline outline-primary outline-offset-1 z-30' 
                                                                : isMultiSelected
                                                                    ? 'outline-2 outline outline-yellow-500 outline-offset-1 z-20'
                                                                    : 'outline-none hover:bg-black/5 hover:border-black/20'
                                                        }`}
                                                        style={{
                                                            left: `${el.x}%`,
                                                            top: `${el.y}%`,
                                                            width: `${el.fontSize}%`,
                                                            aspectRatio: '1/1'
                                                        }}
                                                        onMouseDown={(e) => handleElementMouseDown(e, el)}
                                                    >
                                                        <div className="bg-gray-200 border border-gray-400 w-full h-full flex flex-col items-center justify-center font-mono text-[9px] text-gray-700">
                                                            <span>QR Code</span>
                                                        </div>
                                                        {isSelected && (
                                                            <div 
                                                                className="absolute -top-7 left-0 bg-card border border-border text-foreground rounded shadow-lg flex items-center divide-x divide-border z-50 overflow-hidden h-6 select-none" 
                                                                onMouseDown={e => e.stopPropagation()}
                                                            >
                                                                <div className="flex items-center px-1.5 gap-1 text-[8px] font-mono text-muted-foreground">
                                                                    <Move className="h-2 w-2"/> Move
                                                                </div>
                                                                <button 
                                                                    type="button"
                                                                    onClick={() => handleDuplicateElement(el.id)}
                                                                    className="px-1.5 py-0.5 text-[8px] hover:bg-muted flex items-center gap-1 transition-colors text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 border-l border-border"
                                                                    title="Duplicate Element (Ctrl+D)"
                                                                >
                                                                    Copy
                                                                </button>
                                                                <button 
                                                                    type="button"
                                                                    onClick={() => removeElement(el.id)}
                                                                    className="px-1.5 py-0.5 text-[8px] hover:bg-red-500/20 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 flex items-center gap-1 transition-colors border-l border-border"
                                                                    title="Delete Element"
                                                                >
                                                                    Delete
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            }

                                            const weightClass = 
                                                el.fontWeight === 'black' ? 'font-black' :
                                                el.fontWeight === 'bold' ? 'font-bold' :
                                                el.fontWeight === 'semibold' ? 'font-semibold' : 'font-normal';

                                            const isModuleListKeyword = displayText.includes('{{MODULE_LIST}}') || displayText.includes('{{RESULTS_TABLE}}') || displayText.includes('[Module List]');

                                            return (
                                                <div
                                                    key={el.id}
                                                    className={`absolute cursor-move transform -translate-x-1/2 -translate-y-1/2 p-1 select-none transition-[outline] duration-150 rounded ${
                                                        isSelected 
                                                            ? 'bg-primary/5 border border-dashed border-primary outline-2 outline outline-primary outline-offset-1 z-30' 
                                                            : isMultiSelected
                                                                ? 'bg-yellow-500/10 border border-dashed border-yellow-500 outline-2 outline outline-yellow-500 outline-offset-1 z-20'
                                                                : 'border border-transparent hover:bg-black/[0.02] hover:border-gray-300'
                                                    }`}
                                                    style={{
                                                        left: `${el.x}%`,
                                                        top: `${el.y}%`,
                                                        textAlign: el.align,
                                                        width: `${el.width || 90}%`,
                                                        maxWidth: '100%'
                                                    }}
                                                    onMouseDown={(e) => handleElementMouseDown(e, el)}
                                                    onDoubleClick={() => {
                                                        if (el.type !== 'image' && el.type !== 'qr_code') {
                                                            setIsTextModalOpen(true);
                                                        }
                                                    }}
                                                >
                                                    {el.type === 'divider' ? (
                                                        <div className="w-full flex items-center justify-center py-1">
                                                            <div 
                                                                style={{
                                                                    width: '100%',
                                                                    height: `${el.strokeWidth || 1}px`,
                                                                    backgroundColor: el.color || '#000000',
                                                                    borderRadius: '1px'
                                                                }}
                                                            />
                                                        </div>
                                                    ) : el.type === 'grading_scale' ? (() => {
                                                        const defaultRows = [
                                                            ['Percentage', 'Grade', 'Classification'],
                                                            ['85–100', 'A+', 'Distinction'],
                                                            ['75–84', 'A', 'Excellent'],
                                                            ['65–74', 'B', 'Very Good'],
                                                            ['55–64', 'C', 'Good'],
                                                            ['50–54', 'D', 'Pass'],
                                                            ['Below 50', 'F', 'Fail']
                                                        ];
                                                        let scaleRows = defaultRows;
                                                        if (el.content && el.content !== 'Grading Scale' && el.content.trim() !== '') {
                                                            const lines = el.content.split('\n').filter((l: string) => l.trim() !== '');
                                                            if (lines.length > 0) {
                                                                scaleRows = lines.map((line: string) => {
                                                                    if (line.includes('|')) return line.split('|').map((c: string) => c.trim());
                                                                    if (line.includes('\t')) return line.split('\t').map((c: string) => c.trim());
                                                                    if (line.includes(',')) return line.split(',').map((c: string) => c.trim());
                                                                    return [line.trim()];
                                                                });
                                                            }
                                                        }
                                                        const headerRow = scaleRows[0] || ['Percentage', 'Grade', 'Classification'];
                                                        const bodyRows = scaleRows.slice(1);

                                                        return (
                                                            <div 
                                                                className="w-full text-left font-sans space-y-1 select-none pointer-events-none"
                                                                style={{
                                                                    fontSize: `${el.fontSize * 0.71}px`,
                                                                    fontFamily: getFontFamilyStyle(el.fontFamily),
                                                                    color: el.color || '#000000',
                                                                    lineHeight: el.lineHeight || 1.3
                                                                }}
                                                            >
                                                                <table className="w-full text-[9px] border-collapse font-sans text-left" style={{ color: el.color || '#000000' }}>
                                                                    <thead>
                                                                        <tr className="border-b border-gray-400 font-bold">
                                                                            {headerRow.map((col: string, idx: number) => (
                                                                                <th key={idx} className="py-0.5 pr-3 font-bold">{col}</th>
                                                                            ))}
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody className="divide-y divide-gray-200">
                                                                        {bodyRows.map((row: string[], rIdx: number) => (
                                                                            <tr key={rIdx}>
                                                                                {row.map((cell: string, cIdx: number) => (
                                                                                    <td key={cIdx} className={`py-0.5 pr-3 ${cIdx === 1 ? 'font-bold' : ''}`}>{cell}</td>
                                                                                ))}
                                                                            </tr>
                                                                        ))}
                                                                    </tbody>
                                                                </table>
                                                            </div>
                                                        );
                                                    })() : isModuleListKeyword ? (
                                                        <div className="w-full text-left font-sans space-y-1 text-gray-900 my-1">
                                                            <div className="font-bold text-xs text-gray-900 mb-1.5">Module Name</div>
                                                            <ul className="space-y-1 text-[11px] text-gray-800 list-disc list-inside font-medium leading-relaxed">
                                                                <li>CPP 101 - Introduction to Pharmaceuticals & Pharmacy Practice</li>
                                                                <li>CPP 102 - Prescription Reading & Pharmaceutical Calculations</li>
                                                                <li>CPP 103 - Pharmaceutical Dosage Forms & Drug Administration</li>
                                                                <li>CPP 104 - Pharmaceutical Storage, Quality Assurance & Pharmacy Law</li>
                                                                <li>CPP 105 - Therapeutics of Common Diseases</li>
                                                            </ul>
                                                        </div>
                                                    ) : (
                                                        <div 
                                                            className={weightClass}
                                                            style={{
                                                                fontSize: `${el.fontSize * 0.71}px`,
                                                                fontFamily: getFontFamilyStyle(el.fontFamily),
                                                                color: el.color,
                                                                whiteSpace: 'pre-wrap',
                                                                lineHeight: el.lineHeight || 1.3
                                                            }}
                                                        >
                                                            {formatInlineText(displayText)}
                                                        </div>
                                                    )}

                                                    {isSelected && (
                                                        <>
                                                            <div 
                                                                className="absolute -top-7 left-0 bg-card border border-border text-foreground rounded shadow-lg flex items-center divide-x divide-border z-50 overflow-hidden h-6 select-none" 
                                                                onMouseDown={e => e.stopPropagation()}
                                                            >
                                                                <div className="flex items-center px-1.5 gap-1 text-[8px] font-mono text-muted-foreground">
                                                                    <Move className="h-2 w-2"/> Move
                                                                </div>
                                                                {el.type !== 'image' && el.type !== 'qr_code' && el.type !== 'divider' && (
                                                                    <button 
                                                                        type="button"
                                                                        onClick={() => setIsTextModalOpen(true)}
                                                                        className="px-1.5 py-0.5 text-[8px] hover:bg-muted flex items-center gap-1 transition-colors text-primary font-semibold border-l border-border"
                                                                        title="Edit Text & Format Bold"
                                                                    >
                                                                        <Edit3 className="h-2.5 w-2.5"/> Edit Text
                                                                    </button>
                                                                )}
                                                                <button 
                                                                    type="button"
                                                                    onClick={() => handleDuplicateElement(el.id)}
                                                                    className="px-1.5 py-0.5 text-[8px] hover:bg-muted flex items-center gap-1 transition-colors text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 border-l border-border"
                                                                    title="Duplicate Element (Ctrl+D)"
                                                                >
                                                                    Copy
                                                                </button>
                                                                <button 
                                                                    type="button"
                                                                    onClick={() => removeElement(el.id)}
                                                                    className="px-1.5 py-0.5 text-[8px] hover:bg-red-500/20 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 flex items-center gap-1 transition-colors border-l border-border"
                                                                    title="Delete Element"
                                                                >
                                                                    Delete
                                                                </button>
                                                            </div>
                                                            <div 
                                                                className="absolute right-0 top-0 bottom-0 w-2.5 cursor-col-resize bg-primary/20 hover:bg-primary/50 border-r border-primary flex items-center justify-center rounded-r z-40"
                                                                onMouseDown={(e) => handleResizeMouseDown(e, el)}
                                                                title="Drag right edge to change width"
                                                            >
                                                                <div className="h-3.5 w-[1px] bg-primary" />
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="w-80 bg-background border-l border-border flex flex-col h-full flex-shrink-0 overflow-y-auto p-4 space-y-4">
                    {selectedElementIds.length > 1 ? (
                        <div className="space-y-4">
                            <h3 className="text-xs uppercase font-bold text-yellow-500 tracking-wider flex items-center gap-1.5">
                                ⚡ Bulk Inspector
                            </h3>
                            <Card className="border-border bg-card text-foreground">
                                <CardContent className="p-3.5 space-y-4">
                                    <div className="text-xs text-muted-foreground">
                                        <span className="font-bold text-foreground font-mono text-sm mr-1">{selectedElementIds.length}</span> 
                                        elements currently selected.
                                    </div>
                                    
                                    <div className="space-y-3">
                                        <Label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block border-b border-border pb-1">Horizontal Align</Label>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground px-1"
                                                onClick={() => handleBulkAlign('left')}
                                                title="Align left edges to leftmost item"
                                            >
                                                Align Left
                                            </Button>
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground px-1"
                                                onClick={() => handleBulkAlign('center')}
                                                title="Align centers horizontally"
                                            >
                                                Align Center
                                            </Button>
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground px-1"
                                                onClick={() => handleBulkAlign('right')}
                                                title="Align right edges to rightmost item"
                                            >
                                                Align Right
                                            </Button>
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <Label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block border-b border-border pb-1">Vertical Align</Label>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground px-1"
                                                onClick={() => handleBulkAlign('top')}
                                                title="Align top edges to uppermost item"
                                            >
                                                Align Top
                                            </Button>
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground px-1"
                                                onClick={() => handleBulkAlign('middle')}
                                                title="Align centers vertically"
                                            >
                                                Align Mid
                                            </Button>
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground px-1"
                                                onClick={() => handleBulkAlign('bottom')}
                                                title="Align bottom edges to lowermost item"
                                            >
                                                Align Bottom
                                            </Button>
                                        </div>
                                        <div className="pt-1">
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground w-full"
                                                onClick={() => handleBulkAlign('distribute-v')}
                                                title="Distribute vertically"
                                            >
                                                Distribute Vertically
                                            </Button>
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <Label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block border-b border-border pb-1">Align relative to Canvas</Label>
                                        <div className="grid grid-cols-2 gap-2">
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground"
                                                onClick={() => handleBulkAlign('canvas-center-x')}
                                                title="Center items horizontally on canvas"
                                            >
                                                Center X
                                            </Button>
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground"
                                                onClick={() => handleBulkAlign('canvas-center-y')}
                                                title="Center items vertically on canvas"
                                            >
                                                Center Y
                                            </Button>
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <Label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block border-b border-border pb-1">Typography Alignment (Text)</Label>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground px-1"
                                                onClick={() => handleBulkTextAlign('left')}
                                                title="Set text-align left"
                                            >
                                                Text Left
                                            </Button>
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground px-1"
                                                onClick={() => handleBulkTextAlign('center')}
                                                title="Set text-align center"
                                            >
                                                Text Center
                                            </Button>
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-7 text-[10px] bg-background border-border hover:bg-muted text-foreground hover:text-foreground px-1"
                                                onClick={() => handleBulkTextAlign('right')}
                                                title="Set text-align right"
                                            >
                                                Text Right
                                            </Button>
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-2 border-t border-border pt-3">
                                        <Label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Uniform Styling</Label>
                                        <Button 
                                            variant="outline" 
                                            size="sm" 
                                            className="w-full h-8 text-xs bg-background border-border hover:bg-muted text-foreground hover:text-foreground"
                                            onClick={handleBulkStyleMatch}
                                        >
                                            Copy reference style to all
                                        </Button>
                                    </div>

                                    <Button 
                                        variant="ghost" 
                                        size="sm" 
                                        className="w-full h-8 text-xs text-muted-foreground hover:text-foreground"
                                        onClick={() => setSelectedElementIds([])}
                                    >
                                        Clear Selection
                                    </Button>
                                </CardContent>
                            </Card>
                        </div>
                    ) : selectedElement ? (
                        <div className="space-y-4 font-sans">
                            <h3 className="text-xs uppercase font-bold text-muted-foreground tracking-wider flex items-center justify-between">
                                <span>Properties Inspector</span>
                                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                                    L: {xToLeftCm(selectedElement.x, docDimensions.width)}cm | T: {yToTopCm(selectedElement.y, docDimensions.height)}cm
                                </span>
                            </h3>

                            <Card className="border-border bg-card text-foreground">
                                <CardContent className="p-4 space-y-4">
                                    {selectedElement.type === 'image' ? (
                                        <div className="space-y-3">
                                            <Label className="text-xs text-muted-foreground font-semibold">Signature / Image File Upload</Label>
                                            
                                            {selectedElement.content && (
                                                <div className="p-2 border border-border rounded-md bg-background flex items-center justify-center min-h-[60px] relative">
                                                    <img 
                                                        src={selectedElement.content} 
                                                        alt="Preview" 
                                                        className="max-h-14 object-contain" 
                                                    />
                                                </div>
                                            )}

                                            <div className="space-y-1.5">
                                                <Label htmlFor="imgUrl" className="text-[11px] text-muted-foreground">Image Asset URL or Base64</Label>
                                                <Input 
                                                    id="imgUrl"
                                                    type="text" 
                                                    value={selectedElement.content} 
                                                    onChange={(e) => updateSelectedElement({ content: e.target.value })}
                                                    placeholder="https://... or data:image/png;base64,..."
                                                    className="h-8 bg-background border-border text-xs text-foreground font-mono"
                                                />
                                            </div>

                                            <div className="flex flex-col gap-2 pt-1">
                                                <label className="cursor-pointer block">
                                                    <div className="h-9 bg-card border border-border hover:bg-muted text-foreground rounded-md text-xs flex items-center justify-center gap-2 font-medium transition-colors">
                                                        <ImageIcon className="h-4 w-4 text-primary"/> Choose Signature Image File...
                                                    </div>
                                                    <input 
                                                        type="file" 
                                                        accept="image/*" 
                                                        className="hidden" 
                                                        onChange={(e) => {
                                                            const file = e.target.files?.[0];
                                                            if (file) {
                                                                const reader = new FileReader();
                                                                reader.onload = (event) => {
                                                                    const dataUrl = event.target?.result as string;
                                                                    updateSelectedElement({ content: dataUrl });
                                                                    toast({ title: 'Image Uploaded', description: 'Signature image attached successfully.' });
                                                                };
                                                                reader.readAsDataURL(file);
                                                            }
                                                        }}
                                                    />
                                                </label>

                                                <button 
                                                    type="button" 
                                                    onClick={() => {
                                                        const sampleSvg = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='250' height='70' viewBox='0 0 250 70'><path d='M20 45 Q 40 10, 60 40 T 100 35 T 140 40 T 180 30 T 220 45' stroke='%23000000' stroke-width='2.5' fill='none' stroke-linecap='round'/><text x='130' y='62' font-family='sans-serif' font-size='12' font-weight='bold' fill='%23111111'>Dilip Fonseka</text></svg>";
                                                        updateSelectedElement({ content: sampleSvg });
                                                        toast({ title: 'Sample Signature', description: 'Loaded default signature vector.' });
                                                    }}
                                                    className="h-7 bg-background hover:bg-muted text-primary border border-border rounded text-[11px] font-mono flex items-center justify-center transition-colors"
                                                >
                                                    Use Sample Signature
                                                </button>
                                            </div>
                                        </div>
                                    ) : selectedElement.type !== 'qr_code' && (
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center">
                                                <Label htmlFor="elContent" className="text-xs text-muted-foreground">Content Text</Label>
                                                <div className="flex items-center gap-1.5">
                                                    <button 
                                                        type="button" 
                                                        onClick={() => setIsTextModalOpen(true)}
                                                        className="text-[10px] bg-muted hover:bg-muted text-foreground border border-border px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors"
                                                        title="Open spacious modal editor"
                                                    >
                                                        <Maximize2 className="h-2.5 w-2.5 text-primary"/> Expand
                                                    </button>
                                                    <button 
                                                        type="button" 
                                                        onClick={() => {
                                                            const textarea = document.getElementById('elContent') as HTMLTextAreaElement;
                                                            if (!textarea || !selectedElement) return;
                                                            const start = textarea.selectionStart;
                                                            const end = textarea.selectionEnd;
                                                            const fullText = selectedElement.content || '';
                                                            if (start !== undefined && end !== undefined && start !== end) {
                                                                const selected = fullText.substring(start, end);
                                                                const newText = fullText.substring(0, start) + `**${selected}**` + fullText.substring(end);
                                                                updateSelectedElement({ content: newText });
                                                                toast({ title: 'Bold Applied', description: `Wrapped "${selected}" in bold.` });
                                                            } else {
                                                                toast({ title: 'Selection Hint', description: 'Highlight text in the box below first, then click Bold.' });
                                                            }
                                                        }}
                                                        className="text-[10px] bg-primary/20 hover:bg-primary/30 text-primary border border-primary/40 px-1.5 py-0.5 rounded font-bold transition-colors"
                                                        title="Make highlighted text bold (**text**)"
                                                    >
                                                        ** Bold Selected
                                                    </button>
                                                    {docType === 'Transcript' && (
                                                        <>
                                                            <span className="text-[9px] text-muted-foreground">|</span>
                                                            <button 
                                                                type="button" 
                                                                onClick={() => updateSelectedElement({ content: '{{MODULE_LIST}}' })}
                                                                className="text-[9px] text-primary hover:underline font-mono"
                                                                title="Reset to dynamic database variable"
                                                            >
                                                                Auto Variable
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                            {selectedElement.type === 'info_block' || selectedElement.type === 'sentence' || selectedElement.type === 'paragraph' || selectedElement.type === 'grading_scale' ? (
                                                <textarea
                                                    id="elContent"
                                                    value={selectedElement.content}
                                                    onChange={(e) => updateSelectedElement({ content: e.target.value })}
                                                    className="w-full text-xs border border-border rounded p-2 min-h-[160px] bg-background text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary leading-relaxed"
                                                    placeholder={selectedElement.type === 'grading_scale' ? "Percentage | Grade | Classification\n85–100 | A+ | Distinction\n75–84 | A | Excellent" : "Type content or module list..."}
                                                />
                                            ) : (
                                                <Input 
                                                    id="elContent"
                                                    value={selectedElement.content}
                                                    onChange={(e) => updateSelectedElement({ content: e.target.value })}
                                                    className="h-8 bg-background border-border text-xs text-foreground"
                                                />
                                            )}

                                            <div className="space-y-1 pt-1">
                                                <Label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Insert Dynamic Variable</Label>
                                                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                                                    {[
                                                        { label: 'Transcript Ref ID', code: '{{TRANSCRIPT_REF_ID}}' },
                                                        { label: 'Certificate ID', code: '{{CERTIFICATE_ID}}' },
                                                        { label: 'Student Name', code: '{{STUDENT_NAME}}' },
                                                        { label: 'Student ID', code: '{{STUDENT_ID}}' },
                                                        { label: 'Batch', code: '{{BATCH}}' },
                                                        { label: 'Grade', code: '{{GRADE}}' },
                                                        { label: 'Course Name', code: '{{COURSE_NAME}}' },
                                                        { label: 'Issued Date', code: '{{ISSUED_DATE}}' },
                                                        { label: 'Completed Date', code: '{{COMPLETED_DATE}}' },
                                                        { label: 'Duration', code: '{{DURATION}}' },
                                                        { label: 'NIC', code: '{{NIC}}' },
                                                    ].map((ph) => (
                                                        <button
                                                            key={ph.code}
                                                            type="button"
                                                            onClick={() => {
                                                                const current = selectedElement.content || '';
                                                                updateSelectedElement({ content: current ? `${current} ${ph.code}` : ph.code });
                                                            }}
                                                            className="text-[10px] bg-card hover:bg-muted text-blue-700 dark:text-blue-300 border border-border hover:border-blue-500/50 px-1.5 py-0.5 rounded font-mono transition-colors"
                                                            title={`Click to insert ${ph.code}`}
                                                        >
                                                            +{ph.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-3.5">
                                        <div className="space-y-1">
                                            <Label htmlFor="elSize" className="text-[11px] text-muted-foreground">
                                                {selectedElement.type === 'qr_code' ? 'QR Size (%)' : 'Font Size (px)'}
                                            </Label>
                                            <Input 
                                                id="elSize" 
                                                type="number"
                                                value={selectedElement.fontSize}
                                                onChange={(e) => updateSelectedElement({ fontSize: Math.max(5, parseInt(e.target.value) || 12) })}
                                                className="h-8 bg-background border-border text-xs font-mono font-semibold"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label htmlFor="elWeight" className="text-[11px] text-muted-foreground">Weight</Label>
                                            <Select 
                                                value={selectedElement.fontWeight} 
                                                onValueChange={(val: any) => updateSelectedElement({ fontWeight: val })}
                                                disabled={selectedElement.type === 'qr_code'}
                                            >
                                                <SelectTrigger id="elWeight" className="h-8 bg-background border-border text-xs text-foreground">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-card border-border text-foreground">
                                                    <SelectItem value="normal">Normal</SelectItem>
                                                    <SelectItem value="semibold">Semibold</SelectItem>
                                                    <SelectItem value="bold">Bold</SelectItem>
                                                    <SelectItem value="black">Black</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>

                                    {selectedElement.type !== 'qr_code' && (
                                        <div className="space-y-1.5">
                                            <Label htmlFor="elFontFamily" className="text-xs text-muted-foreground">Typography Font</Label>
                                            <Select 
                                                value={selectedElement.fontFamily || 'Inter'} 
                                                onValueChange={(val: any) => updateSelectedElement({ fontFamily: val })}
                                            >
                                                <SelectTrigger id="elFontFamily" className="h-8 bg-background border-border text-xs text-foreground font-mono">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-card border-border text-foreground text-xs max-h-[320px]">
                                                    {FONT_LIST.map((font) => (
                                                        <SelectItem key={font.value} value={font.value} className="cursor-pointer py-2 hover:bg-muted focus:bg-muted">
                                                            <span style={{ fontFamily: font.family, fontSize: '14px' }}>{font.label}</span>
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    )}

                                    {selectedElement.type !== 'qr_code' && (
                                        <div className="grid grid-cols-2 gap-3.5">
                                            <div className="space-y-1.5">
                                                <Label className="text-[11px] text-muted-foreground">Align</Label>
                                                <div className="flex border border-border rounded overflow-hidden bg-background h-8">
                                                    <Button 
                                                        variant={selectedElement.align === 'left' ? "default" : "ghost"}
                                                        size="icon" 
                                                        className="flex-1 rounded-none border-none h-full text-muted-foreground"
                                                        onClick={() => updateSelectedElement({ align: 'left' })}
                                                    >
                                                        <AlignLeft className="h-3.5 w-3.5"/>
                                                    </Button>
                                                    <Button 
                                                        variant={selectedElement.align === 'center' ? "default" : "ghost"}
                                                        size="icon" 
                                                        className="flex-1 rounded-none border-none h-full text-muted-foreground"
                                                        onClick={() => updateSelectedElement({ align: 'center' })}
                                                    >
                                                        <AlignCenter className="h-3.5 w-3.5"/>
                                                    </Button>
                                                    <Button 
                                                        variant={selectedElement.align === 'right' ? "default" : "ghost"}
                                                        size="icon" 
                                                        className="flex-1 rounded-none border-none h-full text-muted-foreground"
                                                        onClick={() => updateSelectedElement({ align: 'right' })}
                                                    >
                                                        <AlignRight className="h-3.5 w-3.5"/>
                                                    </Button>
                                                </div>
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label htmlFor="elColor" className="text-[11px] text-muted-foreground">Hex Color</Label>
                                                <div className="flex gap-1 bg-background border border-border h-8 rounded px-1.5 items-center">
                                                    <input 
                                                        id="elColor" 
                                                        type="color" 
                                                        value={selectedElement.color}
                                                        onChange={(e) => updateSelectedElement({ color: e.target.value })}
                                                        className="w-4 h-4 p-0 cursor-pointer bg-transparent border-none"
                                                    />
                                                    <span className="text-[10px] font-mono text-foreground">{selectedElement.color.toUpperCase()}</span>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Width slider */}
                                    {selectedElement.type !== 'qr_code' && (
                                        <div className="space-y-2 border-t border-border pt-3">
                                            <Label htmlFor="elWidth" className="text-xs text-muted-foreground">
                                                {selectedElement.type === 'divider' ? 'Line Length / Width (%)' : 'Wrap Width (%)'}
                                            </Label>
                                            <div className="flex items-center gap-3">
                                                <Slider
                                                    id="elWidth"
                                                    min={10}
                                                    max={100}
                                                    step={1}
                                                    value={[selectedElement.width || 90]}
                                                    onValueChange={([val]) => updateSelectedElement({ width: val })}
                                                    className="flex-1"
                                                />
                                                <span className="text-xs font-mono font-semibold text-muted-foreground w-8 text-right">{selectedElement.width || 90}%</span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Horizontal Line Controls (Stroke Weight & Color) */}
                                    {selectedElement.type === 'divider' && (
                                        <div className="space-y-3 border-t border-border pt-3">
                                            <div className="space-y-1.5">
                                                <div className="flex justify-between items-center">
                                                    <Label htmlFor="strokeWidth" className="text-xs text-muted-foreground">Line Weight / Thickness (px)</Label>
                                                    <span className="text-xs font-mono font-bold text-primary">{selectedElement.strokeWidth || 1}px</span>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <Slider
                                                        id="strokeWidth"
                                                        min={1}
                                                        max={15}
                                                        step={1}
                                                        value={[selectedElement.strokeWidth || 1]}
                                                        onValueChange={([val]) => updateSelectedElement({ strokeWidth: val })}
                                                        className="flex-1"
                                                    />
                                                    <Input 
                                                        type="number"
                                                        min="1"
                                                        max="20"
                                                        value={selectedElement.strokeWidth || 1}
                                                        onChange={(e) => updateSelectedElement({ strokeWidth: Math.max(1, parseInt(e.target.value) || 1) })}
                                                        className="w-14 h-8 bg-background border-border text-xs font-mono text-center font-bold"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Precise Placement in Centimeters (Left & Top) */}
                                    <div className="grid grid-cols-2 gap-3.5 pt-3 border-t border-border">
                                        <div className="space-y-1">
                                            <div className="flex justify-between items-center">
                                                <Label htmlFor="elLeftCm" className="text-[11px] text-muted-foreground">Left (cm)</Label>
                                                <span className="text-[9px] font-mono text-muted-foreground">{Math.round(selectedElement.x)}%</span>
                                            </div>
                                            <div className="relative flex items-center">
                                                <Input 
                                                    id="elLeftCm" 
                                                    type="number"
                                                    step="0.1"
                                                    min="0"
                                                    max={docDimensions.width}
                                                    value={xToLeftCm(selectedElement.x, docDimensions.width)}
                                                    onChange={(e) => {
                                                        const val = parseFloat(e.target.value);
                                                        if (!isNaN(val)) {
                                                            updateSelectedElement({ x: leftCmToX(val, docDimensions.width) });
                                                        }
                                                    }}
                                                    className="h-8 bg-background border-border text-xs font-mono font-semibold pr-7"
                                                />
                                                <span className="absolute right-2 text-[10px] text-muted-foreground font-mono pointer-events-none">cm</span>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <div className="flex justify-between items-center">
                                                <Label htmlFor="elTopCm" className="text-[11px] text-muted-foreground">Top (cm)</Label>
                                                <span className="text-[9px] font-mono text-muted-foreground">{Math.round(selectedElement.y)}%</span>
                                            </div>
                                            <div className="relative flex items-center">
                                                <Input 
                                                    id="elTopCm" 
                                                    type="number"
                                                    step="0.1"
                                                    min="0"
                                                    max={docDimensions.height}
                                                    value={yToTopCm(selectedElement.y, docDimensions.height)}
                                                    onChange={(e) => {
                                                        const val = parseFloat(e.target.value);
                                                        if (!isNaN(val)) {
                                                            updateSelectedElement({ y: topCmToY(val, docDimensions.height) });
                                                        }
                                                    }}
                                                    className="h-8 bg-background border-border text-xs font-mono font-semibold pr-7"
                                                />
                                                <span className="absolute right-2 text-[10px] text-muted-foreground font-mono pointer-events-none">cm</span>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            <Button 
                                variant="outline" 
                                size="sm" 
                                className="w-full text-xs border-border hover:bg-muted hover:text-foreground"
                                onClick={() => setSelectedElementId(null)}
                            >
                                Deselect element
                            </Button>
                        </div>
                    ) : (
                        /* Workspace Overview (Figma/Photoshop Help Panel) */
                        <div className="space-y-4">
                            <h3 className="text-xs uppercase font-bold text-muted-foreground tracking-wider">
                                Studio Inspector
                            </h3>
                            <Card className="border-border bg-card text-muted-foreground text-xs">
                                <CardContent className="p-4 space-y-4">
                                    <div className="text-center py-2">
                                        <div className="text-3xl mb-1.5">🎛️</div>
                                        <div className="text-xs font-semibold text-foreground">No active selection</div>
                                        <div className="text-[10px] text-muted-foreground mt-0.5">Select a layer or element to edit vector properties</div>
                                    </div>
                                    
                                    <div className="space-y-2.5 border-t border-border pt-3">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Quick Tips</div>
                                        <ul className="space-y-1.5 text-[11px] list-disc list-inside leading-relaxed pl-1">
                                            <li>Click and hold any element to drag it on the page.</li>
                                            <li>Use the Document Type switcher at top to switch between Certificate & Transcript.</li>
                                            <li>Hold <span className="font-semibold text-foreground font-mono">Shift</span> key to select multiple elements.</li>
                                            <li>Drag the **right border handle** on canvas to resize wrap width.</li>
                                        </ul>
                                    </div>
                                    
                                    <div className="space-y-2 border-t border-border pt-3">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Shortcut Actions</div>
                                        <Button 
                                            variant="outline" 
                                            size="sm" 
                                            className="w-full h-8 text-[11px] bg-card border-border hover:bg-muted text-foreground"
                                            onClick={() => setSelectedElementIds(elements.map(e => e.id))}
                                        >
                                            Select All Layers
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}
                </div>
            </div>
            {/* Modal Dialog for Spacious Text Editing */}
            {selectedElement && (
                <Dialog open={isTextModalOpen} onOpenChange={setIsTextModalOpen}>
                    <DialogContent className="sm:max-w-[700px] bg-background border-border text-foreground shadow-2xl">
                        <DialogHeader>
                            <DialogTitle className="text-base font-semibold flex items-center justify-between">
                                <span className="flex items-center gap-2">
                                    <Edit3 className="h-4 w-4 text-primary"/> Edit Content & Inline Formatting
                                </span>
                                <span className="text-xs font-mono text-primary bg-primary/10 px-2.5 py-0.5 rounded uppercase border border-primary/20">
                                    Type: {selectedElement.type}
                                </span>
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground">
                                Highlight text inside the box below and click <strong>** Bold Selection **</strong> to make specific words bold in real-time.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-3 py-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-card border border-border p-2 rounded-md">
                                <div className="flex items-center gap-2">
                                    <Button 
                                        type="button" 
                                        size="sm" 
                                        onClick={() => {
                                            const textarea = document.getElementById('modalTextarea') as HTMLTextAreaElement;
                                            if (!textarea || !selectedElement) return;
                                            const start = textarea.selectionStart;
                                            const end = textarea.selectionEnd;
                                            const fullText = selectedElement.content || '';
                                            if (start !== undefined && end !== undefined && start !== end) {
                                                const selected = fullText.substring(start, end);
                                                const newText = fullText.substring(0, start) + `**${selected}**` + fullText.substring(end);
                                                updateSelectedElement({ content: newText });
                                                toast({ title: 'Bold Applied', description: `Wrapped "${selected}" in bold.` });
                                            } else {
                                                toast({ title: 'Highlight Text First', description: 'Select the words you want bold inside the box below.' });
                                            }
                                        }}
                                        className="h-8 text-xs bg-primary/20 hover:bg-primary/30 text-primary border border-primary/40 font-bold flex items-center gap-1.5"
                                    >
                                        <Bold className="h-3.5 w-3.5"/> ** Bold Selection **
                                    </Button>
                                    <Button 
                                        type="button" 
                                        size="sm" 
                                        variant="outline"
                                        onClick={() => {
                                            const textarea = document.getElementById('modalTextarea') as HTMLTextAreaElement;
                                            if (!textarea || !selectedElement) return;
                                            const start = textarea.selectionStart;
                                            const end = textarea.selectionEnd;
                                            const fullText = selectedElement.content || '';
                                            if (start !== undefined && end !== undefined && start !== end) {
                                                const selected = fullText.substring(start, end);
                                                const newText = fullText.substring(0, start) + `*${selected}*` + fullText.substring(end);
                                                updateSelectedElement({ content: newText });
                                                toast({ title: 'Italic Applied', description: `Wrapped "${selected}" in italics.` });
                                            } else {
                                                toast({ title: 'Highlight Text First', description: 'Select the words you want italicized inside the box below.' });
                                            }
                                        }}
                                        className="h-8 text-xs border-border hover:bg-muted text-foreground italic font-serif flex items-center gap-1.5"
                                    >
                                        <Italic className="h-3.5 w-3.5"/> * Italic Selection *
                                    </Button>
                                </div>

                                {selectedElement.type === 'grading_scale' ? (
                                    <Button 
                                        type="button" 
                                        size="sm" 
                                        onClick={() => updateSelectedElement({ 
                                            content: "Percentage | Grade | Classification\n85–100 | A+ | Distinction\n75–84 | A | Excellent\n65–74 | B | Very Good\n55–64 | C | Good\n50–54 | D | Pass\nBelow 50 | F | Fail" 
                                        })}
                                        className="h-7 text-[11px] bg-emerald-50 dark:bg-emerald-900/40 hover:bg-emerald-100 dark:hover:bg-emerald-800/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 font-medium flex items-center gap-1"
                                    >
                                        Insert Default Table Rows
                                    </Button>
                                ) : docType === 'Transcript' && (
                                    <div className="flex items-center gap-2 text-xs">
                                        <button 
                                            type="button" 
                                            onClick={() => updateSelectedElement({ content: '{{MODULE_LIST}}' })}
                                            className="text-primary hover:underline font-mono"
                                        >
                                            Auto Variable
                                        </button>
                                        <span className="text-muted-foreground">|</span>
                                        <button 
                                            type="button" 
                                            onClick={() => updateSelectedElement({ 
                                                content: `Module Name:\n• CPP 101 - Introduction to Pharmaceuticals & Pharmacy Practice\n• CPP 102 - Prescription Reading & Pharmaceutical Calculations\n• CPP 103 - Pharmaceutical Dosage Forms & Drug Administration\n• CPP 104 - Pharmaceutical Storage, Quality Assurance & Pharmacy Law\n• CPP 105 - Therapeutics of Common Diseases` 
                                            })}
                                            className="text-blue-600 dark:text-blue-400 hover:underline font-mono"
                                        >
                                            Editable Sample
                                        </button>
                                    </div>
                                )}
                            </div>

                            <textarea 
                                id="modalTextarea"
                                value={selectedElement.type === 'grading_scale' && (!selectedElement.content || selectedElement.content === 'Grading Scale') ? 
                                    "Percentage | Grade | Classification\n85–100 | A+ | Distinction\n75–84 | A | Excellent\n65–74 | B | Very Good\n55–64 | C | Good\n50–54 | D | Pass\nBelow 50 | F | Fail" : selectedElement.content
                                }
                                onChange={(e) => updateSelectedElement({ content: e.target.value })}
                                className="w-full h-56 p-3 bg-card border border-border rounded-md text-sm text-foreground font-mono focus:ring-1 focus:ring-primary focus:outline-none leading-relaxed"
                                placeholder={selectedElement.type === 'grading_scale' ? "Percentage | Grade | Classification\n85–100 | A+ | Distinction\n75–84 | A | Excellent" : "Enter content or module list lines..."}
                            />

                            <div className="space-y-1 pt-1">
                                <Label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Insert Dynamic Variable</Label>
                                <div className="flex flex-wrap gap-1.5">
                                    {[
                                        { label: 'Transcript Ref ID', code: '{{TRANSCRIPT_REF_ID}}' },
                                        { label: 'Certificate ID', code: '{{CERTIFICATE_ID}}' },
                                        { label: 'Student Name', code: '{{STUDENT_NAME}}' },
                                        { label: 'Student ID', code: '{{STUDENT_ID}}' },
                                        { label: 'Batch', code: '{{BATCH}}' },
                                        { label: 'Grade', code: '{{GRADE}}' },
                                        { label: 'Course Name', code: '{{COURSE_NAME}}' },
                                        { label: 'Issued Date', code: '{{ISSUED_DATE}}' },
                                        { label: 'Completed Date', code: '{{COMPLETED_DATE}}' },
                                        { label: 'Duration', code: '{{DURATION}}' },
                                        { label: 'NIC', code: '{{NIC}}' },
                                    ].map((ph) => (
                                        <button
                                            key={ph.code}
                                            type="button"
                                            onClick={() => {
                                                const current = selectedElement.content || '';
                                                updateSelectedElement({ content: current ? `${current} ${ph.code}` : ph.code });
                                            }}
                                            className="text-xs bg-card hover:bg-muted text-blue-700 dark:text-blue-300 border border-border hover:border-blue-500/50 px-2 py-1 rounded font-mono transition-colors"
                                            title={`Click to insert ${ph.code}`}
                                        >
                                            +{ph.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <DialogFooter>
                            <Button onClick={() => setIsTextModalOpen(false)} className="bg-primary hover:bg-primary/90 text-primary-foreground h-8 text-xs font-semibold px-4">
                                Done & Apply
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
};

export default function CertificateDesignPage() {
    return <UnifiedDocumentStudioPage initialDocType="Certificate" />;
}
