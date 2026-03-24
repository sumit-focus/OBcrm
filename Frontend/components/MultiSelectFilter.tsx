'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Check, ChevronDown, X, Filter } from 'lucide-react';

export interface Option {
    label: string;
    value: string;
}

interface MultiSelectFilterProps {
    options: Option[];
    selectedValues: string[];
    onChange: (values: string[]) => void;
    placeholder?: string;
}

export default function MultiSelectFilter({ options, selectedValues, onChange, placeholder = 'Select...' }: MultiSelectFilterProps) {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Handle clicking outside the component to close the dropdown
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const toggleOption = (value: string) => {
        const newValues = selectedValues.includes(value)
            ? selectedValues.filter(v => v !== value)
            : [...selectedValues, value];
        onChange(newValues);
    };

    const clearAll = (e: React.MouseEvent) => {
        e.stopPropagation();
        onChange([]);
    };

    return (
        <div className="relative w-full" ref={dropdownRef}>
            {/* Trigger Button */}
            <div
                className="w-full pl-10 pr-3 py-2 border border-gray-200 rounded-lg focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500 transition-colors bg-white flex items-center justify-between cursor-pointer min-h-[42px] shadow-sm"
                onClick={() => setIsOpen(!isOpen)}
            >
                <Filter className="absolute left-3 w-4 h-4 text-gray-400" />
                <div className="flex-1 truncate text-sm">
                    {selectedValues.length === 0 ? (
                        <span className="text-gray-500">{placeholder}</span>
                    ) : (
                        <span className="text-gray-900 font-medium">
                            {selectedValues.length === 1
                                ? options.find(o => o.value === selectedValues[0])?.label
                                : `${selectedValues.length} selected`}
                        </span>
                    )}
                </div>
                <div className="flex items-center space-x-1 text-gray-400 pl-2">
                    {selectedValues.length > 0 && (
                        <div className="p-1 hover:bg-gray-100 hover:text-gray-700 rounded transition-colors cursor-pointer" onClick={clearAll} title="Clear all">
                            <X className="w-3.5 h-3.5" />
                        </div>
                    )}
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                </div>
            </div>

            {/* Dropdown Menu */}
            {isOpen && (
                <div className="absolute z-50 w-full mt-2 bg-white border border-gray-100 rounded-xl shadow-lg max-h-60 overflow-auto animate-in fade-in slide-in-from-top-2 duration-200 py-1">
                    {options.map((option) => {
                        const isSelected = selectedValues.includes(option.value);
                        return (
                            <div
                                key={option.value}
                                className="flex items-center px-4 py-2.5 hover:bg-gray-50 cursor-pointer text-sm transition-colors group"
                                onClick={() => toggleOption(option.value)}
                            >
                                <div className={`w-4 h-4 mr-3 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300 bg-white group-hover:border-indigo-400'}`}>
                                    {isSelected && <Check className="w-3 h-3 text-white" />}
                                </div>
                                <span className={isSelected ? 'font-medium text-gray-900' : 'text-gray-700'}>
                                    {option.label}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
