
import { Component, ViewChild, ElementRef, AfterViewInit, Input, Output, EventEmitter, inject } from '@angular/core';
import { CommonModule } from '@angular/common';

import { EditorView, basicSetup } from 'codemirror';
import { sql } from '@codemirror/lang-sql';
@Component({
  selector: 'app-test',
  imports: [CommonModule],
  templateUrl: './test.component.html',
  styleUrl: './test.component.scss'
})
export class TestComponent {
  @ViewChild('editor', { static: true }) editorDiv!: ElementRef;
  @Input() initialQuery = '';
  @Output() queryChanged = new EventEmitter<string>();

  private view!: EditorView;

  ngAfterViewInit() {
    this.view = new EditorView({
      doc: this.initialQuery,
      extensions: [
        basicSetup,
        sql(),  // فعال‌سازی mode برای SQL :contentReference[oaicite:4]{index=4}
        EditorView.updateListener.of(update => {
          if (update.docChanged) {
            this.queryChanged.emit(this.view.state.doc.toString());
          }
        })
      ],
      parent: this.editorDiv.nativeElement
    });
  }
}
