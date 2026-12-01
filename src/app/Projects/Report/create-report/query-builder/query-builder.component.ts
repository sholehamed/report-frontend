
import { Component, ViewChild, ElementRef, AfterViewInit, Input, Output, EventEmitter, inject, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';

import { EditorView, basicSetup } from 'codemirror';
import { sql } from '@codemirror/lang-sql';
@Component({
  selector: 'app-query-builder',
  imports: [CommonModule],
  templateUrl: './query-builder.component.html',
  styleUrl: './query-builder.component.scss'
})
export class QueryBuilderComponent {
  @ViewChild('editor', { static: true }) editorDiv!: ElementRef;
  @Input() initialQuery = '';
  @Output() queryChanged = new EventEmitter<string>();

  private view!: EditorView;

  ngAfterViewInit() {
    this.createEditor();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.view && changes['initialQuery'] && !changes['initialQuery'].firstChange) {
      const newQuery = changes['initialQuery'].currentValue;
      const currentText = this.view.state.doc.toString();
      if (newQuery !== currentText) {
        this.view.dispatch({
          changes: {
            from: 0,
            to: currentText.length,
            insert: newQuery
          }
        });
      }
    }
  }

  private createEditor() {
    this.view = new EditorView({
      doc: this.initialQuery,
      extensions: [
        basicSetup,
        sql(),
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
